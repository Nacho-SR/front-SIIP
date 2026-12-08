import assert from 'node:assert/strict';
import {test} from 'node:test';
import {PDFDocument,PDFName} from 'pdf-lib';
import {createHash} from 'node:crypto';
import {validarPdf,MAX_PDF_BYTES,createR2Storage} from '../src/modules/operacion/services/documentos.service.ts';
test('PDF: comprueba estructura sin modificar bytes ni perder la firma hash',async()=>{
 const pdf=await PDFDocument.create();pdf.addPage().drawText('Justificacion ficticia de laboratorio');const contenido=Buffer.from(await pdf.save());
 assert.equal(await validarPdf(contenido),createHash('sha256').update(contenido).digest('hex'));
});
test('PDF: rechaza formato falso, daño, exceso de tamaño y JavaScript en diccionarios anidados',async()=>{
 await assert.rejects(validarPdf(Buffer.from('esto no es PDF')),{codigo:'PDF_NO_VALIDO'});
 await assert.rejects(validarPdf(Buffer.from('%PDF-1.7\nDocumento truncado')),{codigo:'PDF_NO_VALIDO'});
 await assert.rejects(validarPdf(Buffer.alloc(MAX_PDF_BYTES+1)),{codigo:'PDF_DEMASIADO_GRANDE'});
 const pdf=await PDFDocument.create();pdf.addPage();pdf.catalog.set(PDFName.of('Names'),pdf.context.obj({JavaScript:pdf.context.obj({Names:[]})}));
 await assert.rejects(validarPdf(Buffer.from(await pdf.save())),{codigo:'PDF_NO_VALIDO'});
 const adjunto=await PDFDocument.create();adjunto.addPage();adjunto.catalog.set(PDFName.of('AF'),adjunto.context.obj([{EF:{F:adjunto.context.flateStream('archivo incrustado')}}]));
 await assert.rejects(validarPdf(Buffer.from(await adjunto.save())),{codigo:'PDF_NO_VALIDO'});
});
test('sin credenciales no se habilita un almacenamiento alternativo ni se conecta a R2',()=>{
 assert.equal(createR2Storage({R2_ACCOUNT_ID:'',R2_BUCKET:'',R2_ACCESS_KEY_ID:'',R2_SECRET_ACCESS_KEY:''}),undefined);
});
