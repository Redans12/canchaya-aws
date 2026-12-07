#!/bin/bash
# Elimina TODOS los recursos del laboratorio. Ejecutar solo despues de la revision.
source ~/canchaya.env

echo "== Elastic Beanstalk (borra tambien su instancia y grupo de seguridad) =="
aws elasticbeanstalk terminate-environment --environment-name canchaya-tarifa-env
aws elasticbeanstalk wait environment-terminated --environment-names canchaya-tarifa-env
aws elasticbeanstalk delete-application --application-name canchaya-tarifa --terminate-env-by-force

echo "== CloudFront (deshabilitar y luego borrar) =="
ETAG=$(aws cloudfront get-distribution-config --id $CF_ID --query ETag --output text)
aws cloudfront get-distribution-config --id $CF_ID --query DistributionConfig > /tmp/cfg.json
sed -i 's/"Enabled": true/"Enabled": false/' /tmp/cfg.json
aws cloudfront update-distribution --id $CF_ID --if-match $ETAG --distribution-config file:///tmp/cfg.json >/dev/null
aws cloudfront wait distribution-deployed --id $CF_ID
aws cloudfront delete-distribution --id $CF_ID --if-match $(aws cloudfront get-distribution --id $CF_ID --query ETag --output text)
aws cloudfront delete-origin-access-control --id $OAC_ID --if-match $(aws cloudfront get-origin-access-control --id $OAC_ID --query ETag --output text)

echo "== EC2, RDS, DynamoDB =="
aws ec2 terminate-instances --instance-ids $INSTANCE_ID >/dev/null
aws rds delete-db-instance --db-instance-identifier canchaya-db --skip-final-snapshot --delete-automated-backups >/dev/null
aws rds delete-db-snapshot --db-snapshot-identifier canchaya-respaldo-p11 >/dev/null 2>&1
aws dynamodb delete-table --table-name canchaya-eventos >/dev/null
aws ec2 wait instance-terminated --instance-ids $INSTANCE_ID
aws rds wait db-instance-deleted --db-instance-identifier canchaya-db

echo "== S3, SSM, grupos de seguridad =="
aws s3 rb s3://$BUCKET_WEB --force
aws s3 rb s3://$BUCKET_ART --force
aws ssm delete-parameters --names /canchaya/db_password /canchaya/jwt_secret >/dev/null
aws ec2 delete-security-group --group-id $DB_SG
aws ec2 delete-security-group --group-id $APP_SG

echo "== IAM =="
aws iam remove-role-from-instance-profile --instance-profile-name canchaya-app-profile --role-name canchaya-app-role
aws iam delete-instance-profile --instance-profile-name canchaya-app-profile
aws iam delete-role-policy --role-name canchaya-app-role --policy-name canchaya-minimo-privilegio
aws iam delete-role-policy --role-name canchaya-app-role --policy-name canchaya-leer-artefactos
aws iam detach-role-policy --role-name canchaya-app-role --policy-arn arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore
aws iam delete-role --role-name canchaya-app-role
aws iam remove-role-from-instance-profile --instance-profile-name tarifa-eb-ec2-profile --role-name tarifa-eb-ec2-role
aws iam delete-instance-profile --instance-profile-name tarifa-eb-ec2-profile
aws iam detach-role-policy --role-name tarifa-eb-ec2-role --policy-arn arn:aws:iam::aws:policy/AWSElasticBeanstalkWebTier
aws iam delete-role --role-name tarifa-eb-ec2-role
aws iam detach-role-policy --role-name tarifa-eb-service-role --policy-arn arn:aws:iam::aws:policy/service-role/AWSElasticBeanstalkEnhancedHealth
aws iam detach-role-policy --role-name tarifa-eb-service-role --policy-arn arn:aws:iam::aws:policy/AWSElasticBeanstalkManagedUpdatesCustomerRolePolicy
aws iam delete-role --role-name tarifa-eb-service-role

echo "== Recursos restantes con la etiqueta proyecto=canchaya (debe quedar vacio) =="
aws resourcegroupstaggingapi get-resources --tag-filters Key=proyecto,Values=canchaya --query 'ResourceTagMappingList[].ResourceARN' --output text
