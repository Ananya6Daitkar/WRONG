"""Optional regeneration with ReportLab. All assignments are fictional."""
import csv,subprocess,json,pathlib
from reportlab.pdfgen import canvas
from reportlab.graphics.barcode import qrencoder as q
from reportlab.lib.colors import HexColor
base=pathlib.Path('app/examples')
def write(sheet,name):
 with (base/name).open('w',newline='') as f:
  writer=csv.DictWriter(f,fieldnames=list(sheet[0]));writer.writeheader();writer.writerows(sheet)
for key in ['exam','clinic','campus']:
 data=json.loads(subprocess.check_output(['node','--input-type=module','-e',"import {sample} from './app/examples.js';console.log(JSON.stringify(sample('"+key+"')))"]))
 write(data['reg'],key+'-register.csv')
 write(data['input'],key+'-tickets.csv')
 c=canvas.Canvas(str(base/(key+'-tickets.pdf')),pagesize=(560,320),invariant=True)
 c.setTitle('WrongGate / sample destination slips')
 for i,t in enumerate(data['input']):
  c.setFillColor(HexColor('#102440'));c.rect(0,256,560,64,fill=1,stroke=0)
  c.setFillColorRGB(1,1,1);c.setFont('Helvetica-Bold',20);c.drawString(26,280,'WrongGate')
  c.setFont('Helvetica',11);c.drawRightString(534,281,'SAMPLE   /   DESTINATION SLIP      %02d' % (i+1))
  c.setFillColor(HexColor('#102440'))
  for j,(field,label) in enumerate([('id','ID'),('venue','Venue'),('address','Address'),('gate','Gate')]):
   c.setFont('Helvetica-Bold' if j==0 else 'Helvetica',14 if j==0 else 12)
   c.drawString(26,211-38*j,label+': '+t[field])
  qr=q.QRCode(3,q.QRErrorCorrectLevel.M);qr.addData(q.QR8bitByte(t['qr']));qr.makeImpl(False,i)
  for y,row in enumerate(qr.modules):
   for x,v in enumerate(row):
    if v: c.rect(379+x*5,88+(28-y)*5,5,5,stroke=0,fill=1)
  c.setFillColor(HexColor('#e7ecf7'));c.rect(0,0,560,48,fill=1,stroke=0)
  c.setFillColor(HexColor('#36455b'));c.setFont('Helvetica',10);c.drawString(26,21,'Synthetic assignment for testing only. Do not use for navigation.')
  c.showPage()
 c.save()
