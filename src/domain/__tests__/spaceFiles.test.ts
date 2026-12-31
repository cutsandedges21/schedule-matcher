import { describe, expect, it } from 'vitest';
import { cleanFileName, FILE_MAX_BYTES, FILE_NAME_MAX, fileProblem, fileSize, fileType, opensInBrowser, titleOfFile } from '../spaceFiles';

describe('fileProblem', () => {
  it('takes what a group project uses, whatever the case of its ending', () => {
    for (const name of ['Report.docx', 'SLIDES.PPTX', 'photo.heic', 'data.csv', 'plan.v2.pdf']) expect(fileProblem({ name, size: 1000 })).toBeNull();
  });

  it('refuses programs, archives, web pages and files without an ending', () => {
    for (const name of ['setup.exe', 'all.zip', 'page.html', 'drawing.svg', 'macro.docm', 'report.pdf.exe', 'README', 'constructor', 'x.constructor']) {
      expect(fileProblem({ name, size: 1000 }), name).toMatch(/Choose a PDF/);
    }
  });

  it('says how big it is when it is too big, and points to a link', () => {
    expect(fileProblem({ name: 'a.pdf', size: FILE_MAX_BYTES })).toBeNull();
    expect(fileProblem({ name: 'a.pdf', size: 24 * 1024 * 1024 })).toMatch(/24 MB.*save a link/);
    expect(fileProblem({ name: 'a.pdf', size: 0 })).toMatch(/empty/);
  });
});

describe('names', () => {
  it('keeps accents, drops what a file name cannot hold, and never loses the ending', () => {
    expect(cleanFileName('Étude de cas.PDF')).toBe('Étude de cas.pdf');
    expect(cleanFileName('a/b\\c\n.pdf')).toBe('a b c.pdf');
    expect(cleanFileName('.pdf')).toBe('File.pdf');
    const long = cleanFileName(`${'x'.repeat(400)}.docx`);
    expect(long).toHaveLength(FILE_NAME_MAX);
    expect(fileType(long)).toBe('docx');
  });

  it('suggests a title that fits', () => {
    expect(titleOfFile('Lab_report_week_6.docx')).toBe('Lab report week 6');
    expect(titleOfFile(`${'x'.repeat(300)}.pdf`)).toHaveLength(120);
  });
});

it('writes sizes the way people do', () => {
  expect([10, 340_000, 1.5 * 1024 * 1024, 10 * 1024 * 1024].map(fileSize)).toEqual(['1 KB', '332 KB', '1.5 MB', '10 MB']);
});

it('opens what a browser shows, and downloads the rest', () => {
  expect(opensInBrowser('a.PDF')).toBe(true);
  expect(opensInBrowser('a.docx')).toBe(false);
});
