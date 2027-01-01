"""Regenerate three synthetic print batches with ReportLab. No real attendee data."""
from reportlab.pdfgen import canvas
from reportlab.graphics.barcode import qrencoder as q
from reportlab.lib.colors import HexColor
from pathlib import Path
import json,subprocess
root=Path('app/examples')
sample=json.loads(subprocess.check_output(['node','--input-type=module','-e',"import {makeBatch} from './app/rescue.js';console.log(JSON.stringify(makeBatch()))"]))
matrices={}
for link in sample['links']:
 qr=q.QRCode(3,q.QRErrorCorrectLevel.M)
 qr.addData(q.QR8bitByte("https://demo.wronggate.invalid/go/"+link))
 qr.makeImpl(False,1)
 matrices[link]=[''.join('1' if x else '0' for x in row) for row in qr.modules]
(root/'rescue-matrix.json').write_text(json.dumps(matrices))
for idx,start in enumerate([0,40,70],1):
 c=canvas.Canvas(str(root/f"shared-{idx}.pdf"),pagesize=(560,320),invariant=True)
 c.setTitle("WrongGate / synthetic entrance directions")
 for t in sample['rows'][start:([40,70,100][idx-1])]:
  c.setFillColor(HexColor('#102440'));c.rect(0,256,560,64,fill=1,stroke=0)
  c.setFillColorRGB(1,1,1);c.setFont('Helvetica-Bold',20);c.drawString(26,280,'Westbridge Exams')
  c.setFont('Helvetica',11);c.drawRightString(534,281,'DIRECTIONS ONLY   /   SIMULATION')
  c.setFillColor(HexColor('#102440'))
  for j,key in enumerate(['id','session','zone']):
   c.setFont('Helvetica-Bold',15)
   c.drawString(26,205-36*j,('ID' if not j else key.title())+': '+t[key])
  c.setFont('Helvetica',11);c.drawString(26,87,'Check the session on this slip before travel.')
  for y,row in enumerate(matrices[t['link']]):
   for x,v in enumerate(row):
    if v=='1':c.rect(379+x*5,88+(28-y)*5,5,5,stroke=0,fill=1)
  c.setFillColor(HexColor('#e7ecf7'));c.rect(0,0,560,48,fill=1,stroke=0)
  c.setFillColor(HexColor('#36455b'));c.setFont('Helvetica',10);c.drawString(26,21,'Fictional event. QR encodes a reserved .invalid address and cannot open a live destination.')
  c.showPage()
 c.save()
