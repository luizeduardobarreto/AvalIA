import fs from "node:fs";
import path from "node:path";
import { DatabaseSync, backup } from "node:sqlite";
import { dataPath } from "../server/data-paths.mjs";

const destination = process.argv[2] && path.resolve(process.argv[2]);
if (!destination) throw new Error("Informe um diretório novo: node scripts/backup-avalia.mjs /caminho/backup");
const database = path.resolve(process.env.PULSO_DB_PATH || dataPath("pulso.sqlite"));
const source = new DatabaseSync(database,{readOnly:true});
try {
  fs.mkdirSync(destination,{mode:0o700});
  const copy = path.join(destination,"pulso.sqlite");
  await backup(source,copy);
  fs.chmodSync(copy,0o600);
  const snapshot = new DatabaseSync(copy,{readOnly:true});
  try {
    const {quick_check: result} = snapshot.prepare("PRAGMA quick_check").get();
    if (result!=="ok") throw new Error("A cópia do banco não passou na verificação de integridade.");
  } finally {snapshot.close();}

  for (const [name,override] of [["midia",process.env.PULSO_MIDIA_DIR],["exames",process.env.PULSO_EXAMES_DIR],
    ["whatsapp",process.env.PULSO_WHATSAPP_DIR],[".pulso-secret.key",process.env.PULSO_SECRET_KEY_FILE]]) {
    if (name===".pulso-secret.key" && process.env.PULSO_SECRET_KEY) continue;
    const from = path.resolve(override || dataPath(name));
    const relative = path.relative(from,destination);
    if (!relative || (!relative.startsWith(".."+path.sep) && relative!==".." && !path.isAbsolute(relative))) {
      throw new Error("O destino da cópia deve ficar fora dos diretórios de mídia, exames e WhatsApp.");
    }
    if (fs.existsSync(from)) fs.cpSync(from,path.join(destination,name),{recursive:true,errorOnExist:true,force:false});
  }
  console.log("Backup concluído e banco verificado:",destination);
} finally {source.close();}
