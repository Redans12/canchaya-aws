#!/bin/bash
# Paso 4: bucket privado de estaticos + CloudFront con OAC (S3) y /api/* hacia EC2.
set -e
source ~/canchaya.env
BUCKET_WEB=canchaya-estaticos-$ACCOUNT
EC2_DNS=$(aws ec2 describe-instances --instance-ids $INSTANCE_ID --query 'Reservations[0].Instances[0].PublicDnsName' --output text)

aws s3api create-bucket --bucket $BUCKET_WEB --region $REGION --create-bucket-configuration LocationConstraint=$REGION
aws s3api put-public-access-block --bucket $BUCKET_WEB --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
aws s3api put-bucket-encryption --bucket $BUCKET_WEB --server-side-encryption-configuration '{"Rules":[{"ApplyServerSideEncryptionByDefault":{"SSEAlgorithm":"AES256"}}]}'
aws s3 cp saas/public s3://$BUCKET_WEB/ --recursive

OAC_ID=$(aws cloudfront create-origin-access-control --origin-access-control-config Name=canchaya-oac,SigningProtocol=sigv4,SigningBehavior=always,OriginAccessControlOriginType=s3 --query OriginAccessControl.Id --output text)

# Politicas administradas: CachingOptimized, CachingDisabled, AllViewerExceptHostHeader
cat > /tmp/cf.json <<EOF
{"CallerReference":"canchaya-$(date +%s)","Comment":"CanchaYa SaaS","Enabled":true,"DefaultRootObject":"index.html",
 "Origins":{"Quantity":2,"Items":[
  {"Id":"s3-estaticos","DomainName":"$BUCKET_WEB.s3.$REGION.amazonaws.com","OriginAccessControlId":"$OAC_ID","S3OriginConfig":{"OriginAccessIdentity":""}},
  {"Id":"ec2-api","DomainName":"$EC2_DNS","CustomOriginConfig":{"HTTPPort":3000,"HTTPSPort":443,"OriginProtocolPolicy":"http-only"}}]},
 "DefaultCacheBehavior":{"TargetOriginId":"s3-estaticos","ViewerProtocolPolicy":"redirect-to-https","CachePolicyId":"658327ea-f89d-4fab-a63d-7e88639e58f6"},
 "CacheBehaviors":{"Quantity":1,"Items":[{"PathPattern":"/api/*","TargetOriginId":"ec2-api","ViewerProtocolPolicy":"https-only",
  "AllowedMethods":{"Quantity":7,"Items":["GET","HEAD","OPTIONS","PUT","POST","PATCH","DELETE"],"CachedMethods":{"Quantity":2,"Items":["GET","HEAD"]}},
  "CachePolicyId":"4135ea2d-6df8-44a3-9df3-4b5a84be39ad","OriginRequestPolicyId":"b689b0a8-53d0-40ab-baf2-68738e2966ac"}]}}
EOF
read CF_ID CF_DOMAIN <<< $(aws cloudfront create-distribution --distribution-config file:///tmp/cf.json --query 'Distribution.[Id,DomainName]' --output text)

# El bucket solo acepta lecturas firmadas por ESTA distribucion
aws s3api put-bucket-policy --bucket $BUCKET_WEB --policy "{\"Version\":\"2012-10-17\",\"Statement\":[{\"Sid\":\"SoloCloudFrontOAC\",\"Effect\":\"Allow\",\"Principal\":{\"Service\":\"cloudfront.amazonaws.com\"},\"Action\":\"s3:GetObject\",\"Resource\":\"arn:aws:s3:::$BUCKET_WEB/*\",\"Condition\":{\"StringEquals\":{\"AWS:SourceArn\":\"arn:aws:cloudfront::$ACCOUNT:distribution/$CF_ID\"}}}]}"
printf "BUCKET_WEB=%s\nOAC_ID=%s\nEC2_DNS=%s\nCF_ID=%s\nCF_DOMAIN=%s\n" $BUCKET_WEB $OAC_ID $EC2_DNS $CF_ID $CF_DOMAIN >> ~/canchaya.env
echo "URL del SaaS: https://$CF_DOMAIN"
