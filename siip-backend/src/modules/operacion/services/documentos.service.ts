import {createHash} from 'node:crypto';
import {Worker} from 'node:worker_threads';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {HttpError} from '../../../shared/http-error.js';
import type {Env} from '../../../env.js';

export const MAX_PDF_BYTES=20*1024*1024;
let validando=0;
export interface DocumentStorage {
  put(key:string,contenido:Buffer):Promise<void>;
  get(key:string,tamano:number):Promise<Buffer>;
  delete(key:string):Promise<void>;
  close?():void;
}
export async function validarPdf(contenido:Buffer) {
  if(!contenido.length||contenido.length>MAX_PDF_BYTES) throw new HttpError(413,'PDF_DEMASIADO_GRANDE','El PDF debe tener contenido y no superar 20 MiB.');
  if(contenido.subarray(0,5).toString('ascii')!=='%PDF-') throw new HttpError(422,'PDF_NO_VALIDO','El archivo no tiene una cabecera PDF válida.');
  if(validando>=2)throw new HttpError(429,'VALIDACION_PDF_OCUPADA','Hay documentos en validación. Intenta de nuevo en unos segundos.');
  validando++;
  try {
    const ts=import.meta.url.endsWith('.ts');
    const worker=new Worker(new URL(ts?'./validar-pdf.worker.ts':'./validar-pdf.worker.js',import.meta.url),{
      workerData:contenido,resourceLimits:{maxOldGenerationSizeMb:128,stackSizeMb:4},
      execArgv:ts?['--import',pathToFileURL(createRequire(import.meta.url).resolve('tsx')).href]:[],
    });
    const valido=await new Promise<boolean>((resolve)=>{
      const timer=setTimeout(()=>{void worker.terminate();resolve(false);},10000);
      const terminar=(ok:boolean)=>{clearTimeout(timer);void worker.terminate();resolve(ok);};
      worker.once('message',ok=>terminar(ok===true));worker.once('error',()=>terminar(false));worker.once('exit',()=>terminar(false));
    });
    if(!valido)throw new Error('PDF no comprobado');
  }catch{throw new HttpError(422,'PDF_NO_VALIDO','Usa un PDF legible, sin contraseña, archivos incrustados ni JavaScript, que pueda comprobarse dentro de los límites del servicio.');}
  finally{validando--;}
  return createHash('sha256').update(contenido).digest('hex');
}
export function createR2Storage(env:Env):DocumentStorage|undefined {
  if(!env.R2_ACCOUNT_ID||!env.R2_BUCKET||!env.R2_ACCESS_KEY_ID||!env.R2_SECRET_ACCESS_KEY)return;
  async function crearCliente(){
    const sdk=await import('@aws-sdk/client-s3');
    return{sdk,client:new sdk.S3Client({region:'auto',maxAttempts:2,requestHandler:{connectionTimeout:5000,requestTimeout:60000},endpoint:`https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      credentials:{accessKeyId:env.R2_ACCESS_KEY_ID!,secretAccessKey:env.R2_SECRET_ACCESS_KEY!},requestChecksumCalculation:'WHEN_REQUIRED',responseChecksumValidation:'WHEN_REQUIRED'})};
  }
  let conexion:ReturnType<typeof crearCliente>|undefined;
  const conectar=()=>conexion??=crearCliente();
  const Bucket=env.R2_BUCKET;
  return {
    close(){if(conexion)void conexion.then(({client})=>client.destroy()).catch(()=>{});},
    async put(Key,Body){try{const{client,sdk}=await conectar();await client.send(new sdk.PutObjectCommand({Bucket,Key,Body,ContentType:'application/pdf',IfNoneMatch:'*'}));}catch{throw new HttpError(503,'R2_NO_DISPONIBLE','No se pudo guardar el PDF en el almacenamiento privado.');}},
    async get(Key,tamano){try{
      const{client,sdk}=await conectar();const result=await client.send(new sdk.GetObjectCommand({Bucket,Key}));
      if(result.ContentLength!==tamano||tamano>MAX_PDF_BYTES||!result.Body)throw new Error('Tamaño discordante');
      return Buffer.from(await result.Body.transformToByteArray());
    }catch{throw new HttpError(503,'DOCUMENTO_NO_DISPONIBLE','No se pudo recuperar el documento íntegro del almacenamiento privado.');}},
    async delete(Key){try{const{client,sdk}=await conectar();await client.send(new sdk.DeleteObjectCommand({Bucket,Key}));}catch{throw new HttpError(503,'R2_LIMPIEZA_PENDIENTE','No se pudo limpiar una carga que no llegó a registrarse.');}},
  };
}
