#!/bin/bash
# Paso 2: secretos en SSM, bucket privado de artefactos y EC2 con la API.
# Requiere que canchaya-db este 'available'. Ejecutar en CloudShell desde la raiz del repo.
set -e
source ~/canchaya.env
DB_HOST=$(aws rds describe-db-instances --db-instance-identifier canchaya-db --query 'DBInstances[0].Endpoint.Address' --output text)
BUCKET_ART=canchaya-artefactos-$ACCOUNT

# Secretos aleatorios en Parameter Store (SecureString). Nunca se escriben en el repo.
aws ssm put-parameter --name /canchaya/db_password --type SecureString --value "$(openssl rand -base64 24 | tr -dc 'A-Za-z0-9')" --overwrite
aws ssm put-parameter --name /canchaya/jwt_secret  --type SecureString --value "$(openssl rand -hex 32)" --overwrite

# Bucket privado para el codigo (separado del contenido distribuido)
aws s3api create-bucket --bucket $BUCKET_ART --region $REGION --create-bucket-configuration LocationConstraint=$REGION
aws s3api put-public-access-block --bucket $BUCKET_ART --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
(zip -qr /tmp/canchaya-saas.zip saas -x 'saas/node_modules/*') && aws s3 cp /tmp/canchaya-saas.zip s3://$BUCKET_ART/canchaya-saas.zip
aws iam put-role-policy --role-name canchaya-app-role --policy-name canchaya-leer-artefactos \
  --policy-document "{\"Version\":\"2012-10-17\",\"Statement\":[{\"Effect\":\"Allow\",\"Action\":\"s3:GetObject\",\"Resource\":\"arn:aws:s3:::$BUCKET_ART/*\"}]}"

# Puerto 3000 solo desde CloudFront (lista de prefijos administrada). Sin puerto 22.
CF_PL=$(aws ec2 describe-managed-prefix-lists --filters Name=prefix-list-name,Values=com.amazonaws.global.cloudfront.origin-facing --query 'PrefixLists[0].PrefixListId' --output text)
aws ec2 authorize-security-group-ingress --group-id $APP_SG --ip-permissions "IpProtocol=tcp,FromPort=3000,ToPort=3000,PrefixListIds=[{PrefixListId=$CF_PL}]"

cat > /tmp/userdata.sh <<EOF
#!/bin/bash
set -ex
dnf install -y nodejs20 nodejs20-npm postgresql15 unzip
command -v node || ln -s /usr/bin/node-20 /usr/bin/node
command -v npm  || ln -s /usr/bin/npm-20 /usr/bin/npm
useradd --system --create-home --home-dir /opt/canchaya --shell /sbin/nologin canchaya
mkdir -p /opt/canchaya/certs
curl -s -o /opt/canchaya/certs/global-bundle.pem https://truststore.pki.rds.amazonaws.com/global/global-bundle.pem
aws s3 cp s3://$BUCKET_ART/canchaya-saas.zip /tmp/app.zip --region $REGION
unzip -o /tmp/app.zip -d /tmp && mv /tmp/saas /opt/canchaya/app
cd /opt/canchaya/app && npm install --omit=dev
chown -R canchaya:canchaya /opt/canchaya
printf "AWS_REGION=$REGION\nDB_HOST=$DB_HOST\nPORT=3000\nDB_CA_FILE=/opt/canchaya/certs/global-bundle.pem\n" > /etc/canchaya.env
chown root:canchaya /etc/canchaya.env && chmod 640 /etc/canchaya.env
cp /opt/canchaya/app/deploy/canchaya.service /etc/systemd/system/
systemctl daemon-reload && systemctl enable canchaya
EOF

AMI=$(aws ssm get-parameter --name /aws/service/ami-amazon-linux-latest/al2023-ami-kernel-default-x86_64 --query Parameter.Value --output text)
INSTANCE_ID=$(aws ec2 run-instances --image-id $AMI --instance-type t3.micro --security-group-ids $APP_SG \
  --iam-instance-profile Name=canchaya-app-profile --metadata-options HttpTokens=required \
  --user-data file:///tmp/userdata.sh \
  --tag-specifications 'ResourceType=instance,Tags=[{Key=Name,Value=canchaya-app},{Key=proyecto,Value=canchaya}]' \
  --query 'Instances[0].InstanceId' --output text)
printf "DB_HOST=%s\nBUCKET_ART=%s\nINSTANCE_ID=%s\n" $DB_HOST $BUCKET_ART $INSTANCE_ID >> ~/canchaya.env
echo "EC2 $INSTANCE_ID creada. Siguiente: migraciones (ver README, paso 3)."
