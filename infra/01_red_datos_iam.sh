#!/bin/bash
# Paso 1: grupos de seguridad, RDS PostgreSQL privada, DynamoDB y rol de la app.
# Ejecutar en AWS CloudShell. No contiene secretos: la contrasena maestra la genera
# y guarda AWS Secrets Manager (--manage-master-user-password).
set -e
REGION=$(aws configure get region || echo us-east-2)
ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
VPC_ID=$(aws ec2 describe-vpcs --filters Name=isDefault,Values=true --query 'Vpcs[0].VpcId' --output text)

# Grupos de seguridad: la base solo acepta conexiones desde el grupo de la app
APP_SG=$(aws ec2 create-security-group --group-name canchaya-app-sg --description "SaaS CanchaYa - servidor de aplicacion" --vpc-id $VPC_ID --query GroupId --output text)
DB_SG=$(aws ec2 create-security-group --group-name canchaya-db-sg --description "RDS CanchaYa - solo desde la app" --vpc-id $VPC_ID --query GroupId --output text)
aws ec2 authorize-security-group-ingress --group-id $DB_SG --protocol tcp --port 5432 --source-group $APP_SG

# RDS PostgreSQL: privada, cifrada en reposo, con respaldos automaticos
aws rds create-db-instance --db-instance-identifier canchaya-db --engine postgres \
  --db-instance-class db.t4g.micro --allocated-storage 20 --storage-type gp3 \
  --db-name canchaya --master-username canchaya_admin --manage-master-user-password \
  --vpc-security-group-ids $DB_SG --no-publicly-accessible --storage-encrypted \
  --backup-retention-period 1 --no-multi-az --tags Key=proyecto,Value=canchaya

# DynamoDB: pk = ORG#<org>#CANCHA#<cancha>, sk = <fecha ISO>#<uuid>, cifrada con KMS
aws dynamodb create-table --table-name canchaya-eventos \
  --attribute-definitions AttributeName=pk,AttributeType=S AttributeName=sk,AttributeType=S \
  --key-schema AttributeName=pk,KeyType=HASH AttributeName=sk,KeyType=RANGE \
  --billing-mode PAY_PER_REQUEST --sse-specification Enabled=true,SSEType=KMS \
  --tags Key=proyecto,Value=canchaya

# Rol de la app (minimo privilegio): solo PutItem y Query en la tabla, leer sus parametros
cat > /tmp/trust.json <<'EOF'
{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"Service":"ec2.amazonaws.com"},"Action":"sts:AssumeRole"}]}
EOF
cat > /tmp/policy.json <<EOF
{"Version":"2012-10-17","Statement":[
 {"Sid":"EventosMinimoPrivilegio","Effect":"Allow","Action":["dynamodb:PutItem","dynamodb:Query"],
  "Resource":"arn:aws:dynamodb:$REGION:$ACCOUNT:table/canchaya-eventos"},
 {"Sid":"LeerConfigApp","Effect":"Allow","Action":["ssm:GetParameter","ssm:GetParameters"],
  "Resource":"arn:aws:ssm:$REGION:$ACCOUNT:parameter/canchaya/*"}]}
EOF
aws iam create-role --role-name canchaya-app-role --assume-role-policy-document file:///tmp/trust.json
aws iam put-role-policy --role-name canchaya-app-role --policy-name canchaya-minimo-privilegio --policy-document file:///tmp/policy.json
aws iam attach-role-policy --role-name canchaya-app-role --policy-arn arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore
aws iam create-instance-profile --instance-profile-name canchaya-app-profile
aws iam add-role-to-instance-profile --instance-profile-name canchaya-app-profile --role-name canchaya-app-role

printf "VPC_ID=%s\nAPP_SG=%s\nDB_SG=%s\nACCOUNT=%s\nREGION=%s\n" $VPC_ID $APP_SG $DB_SG $ACCOUNT $REGION > ~/canchaya.env
echo "Listo. Variables guardadas en ~/canchaya.env"
