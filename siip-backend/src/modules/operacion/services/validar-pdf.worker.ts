import {parentPort,workerData} from 'node:worker_threads';
import {PDFDocument,PDFDict,PDFName,PDFArray,PDFRawStream,type PDFObject} from 'pdf-lib';
try {
  const pdf=await PDFDocument.load(workerData as Uint8Array,{throwOnInvalidObject:true,updateMetadata:false});
  if(!pdf.getPageCount())throw new Error('Sin páginas');
  const pendientes:PDFObject[]=pdf.context.enumerateIndirectObjects().map(([,o])=>o),vistos=new Set<PDFObject>();
  while(pendientes.length){
    const obj=pendientes.pop()!;if(vistos.has(obj))continue;vistos.add(obj);
    if(obj instanceof PDFDict){
      if(['JavaScript','JS','EmbeddedFiles','EF','AF','Launch','XFA'].some(k=>obj.has(PDFName.of(k))))throw new Error('Contenido activo');
      if(['/JavaScript','/Launch'].includes(obj.get(PDFName.of('S'))?.toString()??''))throw new Error('Acción activa');
      for(const [,value]of obj.entries())pendientes.push(value);
    }else if(obj instanceof PDFArray)pendientes.push(...obj.asArray());
    else if(obj instanceof PDFRawStream)pendientes.push(obj.dict);
  }
  parentPort!.postMessage(true);
}catch{parentPort!.postMessage(false);}
