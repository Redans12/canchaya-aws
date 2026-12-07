// Configuracion: secretos desde SSM Parameter Store (SecureString), nunca en el codigo.
const { SSMClient, GetParametersCommand } = require('@aws-sdk/client-ssm');

const REGION = process.env.AWS_REGION || 'us-east-2';

async function loadConfig() {
  const cfg = {
    region: REGION,
    port: Number(process.env.PORT || 3000),
    ddbTable: process.env.DDB_TABLE || 'canchaya-eventos',
    dbHost: process.env.DB_HOST,
    dbName: process.env.DB_NAME || 'canchaya',
    dbUser: process.env.DB_USER || 'canchaya_app',
    dbPassword: process.env.DB_PASSWORD,
    jwtSecret: process.env.JWT_SECRET,
    caFile: process.env.DB_CA_FILE || '/opt/canchaya/certs/global-bundle.pem',
  };

  if (!cfg.dbPassword || !cfg.jwtSecret) {
    const ssm = new SSMClient({ region: REGION });
    const out = await ssm.send(new GetParametersCommand({
      Names: ['/canchaya/db_password', '/canchaya/jwt_secret'],
      WithDecryption: true,
    }));
    for (const p of out.Parameters || []) {
      if (p.Name.endsWith('db_password')) cfg.dbPassword = p.Value;
      if (p.Name.endsWith('jwt_secret')) cfg.jwtSecret = p.Value;
    }
  }
  if (!cfg.dbHost || !cfg.dbPassword || !cfg.jwtSecret) {
    throw new Error('Configuracion incompleta: DB_HOST, db_password o jwt_secret');
  }
  return cfg;
}

module.exports = { loadConfig };
