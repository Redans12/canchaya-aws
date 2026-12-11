// Historial de eventos en DynamoDB. La clave se construye SIEMPRE en el servidor
// a partir de la organizacion autorizada; el cliente nunca la envia.
const crypto = require('crypto');
const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocumentClient, PutCommand, QueryCommand } = require('@aws-sdk/lib-dynamodb');

let doc, table;

function initEvents(cfg) {
  doc = DynamoDBDocumentClient.from(new DynamoDBClient({ region: cfg.region }));
  table = cfg.ddbTable;
}

const pk = (orgId, canchaId) => `ORG#${orgId}#CANCHA#${canchaId}`;

async function registrarEvento({ orgId, canchaId, tipo, usuarioId, detalle }) {
  const fecha = new Date().toISOString();
  await doc.send(new PutCommand({
    TableName: table,
    Item: {
      pk: pk(orgId, canchaId),
      sk: `${fecha}#${crypto.randomUUID()}`,
      tipo, usuarioId, fecha,
      detalle: JSON.parse(JSON.stringify(detalle || {})), // fechas a texto: DynamoDB no acepta objetos Date
    },
  }));
}

async function historial(orgId, canchaId) {
  const out = await doc.send(new QueryCommand({
    TableName: table,
    KeyConditionExpression: 'pk = :pk',
    ExpressionAttributeValues: { ':pk': pk(orgId, canchaId) },
    ScanIndexForward: false,
    Limit: 50,
  }));
  return out.Items || [];
}

module.exports = { initEvents, registrarEvento, historial };
