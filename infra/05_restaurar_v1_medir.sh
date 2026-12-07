#!/bin/bash
# Publica una version y mide el tiempo hasta que el entorno queda Ready/Green con ella.
# Uso: bash infra/05_restaurar_v1_medir.sh v1
VERSION=${1:-v1}
INICIO=$(date +%s)
echo "Inicio: $(date -u +%H:%M:%S) UTC -> desplegando $VERSION"
aws elasticbeanstalk update-environment --environment-name canchaya-tarifa-env --version-label $VERSION --query '[Status,VersionLabel]' --output text
sleep 15
while true; do
  read ST HE VL <<< $(aws elasticbeanstalk describe-environments --environment-names canchaya-tarifa-env --query 'Environments[0].[Status,Health,VersionLabel]' --output text)
  echo "$(date -u +%H:%M:%S)  $ST  $HE  $VL"
  [ "$ST" = "Ready" ] && [ "$HE" = "Green" ] && [ "$VL" = "$VERSION" ] && break
  sleep 10
done
echo "RECUPERACION COMPLETA en $(( $(date +%s) - INICIO )) segundos"
