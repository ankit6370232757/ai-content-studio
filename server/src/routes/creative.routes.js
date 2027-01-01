import { Router } from 'express';
import PDFDocument from 'pdfkit';
import { Document, HeadingLevel, Packer, Paragraph } from 'docx';
import { z } from 'zod';
import { assistText } from '../services/gemini.js';
import { consumeGeneration, releaseGeneration } from '../services/billing.js';

const router = Router();
const assistantSchema = z.object({
  action: z.enum(['improve', 'expand', 'shorten', 'rewrite', 'translate']),
  text: z.string().trim().min(1).max(12000),
  targetLanguage: z.string().trim().max(80).default(''),
  tone: z.enum(['friendly', 'formal', 'bold']).default('friendly')
});
const exportSchema = z.object({
  title: z.string().trim().min(1).max(160).default('Content draft'),
  text: z.string().trim().min(1).max(20000)
});

router.post('/assistant', async (req, res, next) => {
  let usage;
  try {
    const body = assistantSchema.parse(req.body);
    usage = await consumeGeneration(req.user._id);
    const output = await assistText(body);
    res.json({ output, usage });
  } catch (error) {
    if (usage) {
      try {
        await releaseGeneration(req.user._id, usage.month);
      } catch (releaseError) {
        console.error('Failed to restore writing-assistant quota:', releaseError);
      }
    }
    next(error);
  }
});

function safeFilename(value) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'content-draft';
}

function makePdf(title, text) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    const document = new PDFDocument({ size: 'A4', margin: 54, info: { Title: title } });
    document.on('data', chunk => chunks.push(chunk));
    document.on('end', () => resolve(Buffer.concat(chunks)));
    document.on('error', reject);
    document.fontSize(20).font('Helvetica-Bold').text(title, { lineGap: 5 });
    document.moveDown(0.7);
    document.fontSize(11).font('Helvetica').text(text, { lineGap: 4 });
    document.end();
  });
}

router.post('/export/pdf', async (req, res, next) => {
  try {
    const body = exportSchema.parse(req.body);
    const file = await makePdf(body.title, body.text);
    res.type('application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${safeFilename(body.title)}.pdf"`);
    res.send(file);
  } catch (error) {
    next(error);
  }
});

router.post('/export/docx', async (req, res, next) => {
  try {
    const body = exportSchema.parse(req.body);
    const document = new Document({
      sections: [{
        children: [
          new Paragraph({ text: body.title, heading: HeadingLevel.TITLE }),
          ...body.text.split(/\r?\n/).map(line => new Paragraph(line || ' '))
        ]
      }]
    });
    const file = await Packer.toBuffer(document);
    res.type('application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    res.setHeader('Content-Disposition', `attachment; filename="${safeFilename(body.title)}.docx"`);
    res.send(file);
  } catch (error) {
    next(error);
  }
});

export default router;
