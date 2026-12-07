#!/bin/bash
# Paso 5: app PaaS en Elastic Beanstalk (instancia unica) con versiones v1 y v2.
# Uso: bash infra/04_elastic_beanstalk.sh <TU_IP_PUBLICA>
set -e
source ~/canchaya.env
MI_IP=${1:?Indica tu IP publica: bash 04_elastic_beanstalk.sh 1.2.3.4}

cat > /tmp/eb-ec2.json <<'EOF'
{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"Service":"ec2.amazonaws.com"},"Action":"sts:AssumeRole"}]}
EOF
cat > /tmp/eb-svc.json <<'EOF'
{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"Service":"elasticbeanstalk.amazonaws.com"},"Action":"sts:AssumeRole"}]}
EOF
aws iam create-role --role-name tarifa-eb-ec2-role --assume-role-policy-document file:///tmp/eb-ec2.json
aws iam attach-role-policy --role-name tarifa-eb-ec2-role --policy-arn arn:aws:iam::aws:policy/AWSElasticBeanstalkWebTier
aws iam create-instance-profile --instance-profile-name tarifa-eb-ec2-profile
aws iam add-role-to-instance-profile --instance-profile-name tarifa-eb-ec2-profile --role-name tarifa-eb-ec2-role
aws iam create-role --role-name tarifa-eb-service-role --assume-role-policy-document file:///tmp/eb-svc.json
aws iam attach-role-policy --role-name tarifa-eb-service-role --policy-arn arn:aws:iam::aws:policy/service-role/AWSElasticBeanstalkEnhancedHealth
aws iam attach-role-policy --role-name tarifa-eb-service-role --policy-arn arn:aws:iam::aws:policy/AWSElasticBeanstalkManagedUpdatesCustomerRolePolicy

for v in v1 v2; do
  (cd tarifa-eb/$v && zip -q /tmp/tarifa-$v.zip app.js package.json)
  aws s3 cp /tmp/tarifa-$v.zip s3://$BUCKET_ART/eb/tarifa-$v.zip
done

aws elasticbeanstalk create-application --application-name canchaya-tarifa --description "Calculadora de tarifa de canchas"
aws elasticbeanstalk create-application-version --application-name canchaya-tarifa --version-label v1 --source-bundle S3Bucket=$BUCKET_ART,S3Key=eb/tarifa-v1.zip --description "v1 tarifa por horas"
aws elasticbeanstalk create-application-version --application-name canchaya-tarifa --version-label v2 --source-bundle S3Bucket=$BUCKET_ART,S3Key=eb/tarifa-v2.zip --description "v2 recargo nocturno 20%"

STACK=$(aws elasticbeanstalk list-available-solution-stacks --query 'SolutionStacks[?contains(@, `Amazon Linux 2023`) && contains(@, `Node.js 22`)] | [0]' --output text)
aws elasticbeanstalk create-environment --application-name canchaya-tarifa --environment-name canchaya-tarifa-env \
  --solution-stack-name "$STACK" --version-label v1 --option-settings \
  Namespace=aws:elasticbeanstalk:environment,OptionName=EnvironmentType,Value=SingleInstance \
  Namespace=aws:elasticbeanstalk:environment,OptionName=ServiceRole,Value=tarifa-eb-service-role \
  Namespace=aws:autoscaling:launchconfiguration,OptionName=IamInstanceProfile,Value=tarifa-eb-ec2-profile \
  Namespace=aws:ec2:instances,OptionName=InstanceTypes,Value=t3.micro \
  Namespace=aws:elasticbeanstalk:healthreporting:system,OptionName=SystemType,Value=enhanced

aws elasticbeanstalk wait environment-exists --environment-names canchaya-tarifa-env
# Sin HTTPS: el acceso se restringe a la IP autorizada (solo entradas ficticias)
EB_SG=$(aws ec2 describe-security-groups --filters Name=tag:elasticbeanstalk:environment-name,Values=canchaya-tarifa-env --query 'SecurityGroups[0].GroupId' --output text)
aws ec2 revoke-security-group-ingress --group-id $EB_SG --protocol tcp --port 80 --cidr 0.0.0.0/0
aws ec2 authorize-security-group-ingress --group-id $EB_SG --protocol tcp --port 80 --cidr $MI_IP/32
echo "EB_SG=$EB_SG" >> ~/canchaya.env
