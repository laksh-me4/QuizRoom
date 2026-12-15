import { validateQuestions } from '../shared/questions.js'

const headers = ['question', 'a', 'b', 'c', 'd', 'correct']
const maxFileBytes = 5 * 1024 * 1024

function rowsToQuestions(rows) {
  const populated = rows.filter((row) =>
    row.some((cell) => cell != null && String(cell).trim()),
  )
  const header =
    populated.shift()?.map((cell) =>
      String(cell ?? '')
        .trim()
        .toLowerCase(),
    ) ?? []
  const columns = headers.map((name) => header.indexOf(name))
  if (columns.includes(-1)) {
    throw new Error('Use these column headers: Question, A, B, C, D, Correct.')
  }
  return populated.map((row) => {
    const [question, ...values] = columns.map((column) =>
      String(row[column] ?? '').trim(),
    )
    const correct = values.pop().toUpperCase()
    return {
      question,
      options: values,
      correctIndex: ['A', 'B', 'C', 'D'].indexOf(correct),
    }
  })
}

function textToQuestions(text) {
  const questions = []
  let fields = []
  for (const line of text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)) {
    const match = /^(Question|[ABCD]|Correct)\s*:\s*(.*)$/i.exec(line)
    const key = match?.[1].toLowerCase()
    if (key === 'question' && fields.length) {
      throw new Error(
        `Question ${questions.length + 1} needs A:, B:, C:, D:, and Correct: lines.`,
      )
    }
    if (match) {
      if (key !== headers[fields.length]) {
        throw new Error(
          `Question ${questions.length + 1}: expected ${headers[fields.length]}: before ${key}:.`,
        )
      }
      fields.push(match[2])
      if (key === 'correct') {
        const [question, a, b, c, d, correct] = fields
        questions.push({
          question,
          options: [a, b, c, d],
          correctIndex: ['A', 'B', 'C', 'D'].indexOf(correct.toUpperCase()),
        })
        fields = []
      }
    } else if (fields.length) {
      // Allow a long question or answer to wrap onto another line.
      fields[fields.length - 1] += ' ' + line
    } else {
      throw new Error(
        'Start each question with Question: and use the PDF or text format shown below.',
      )
    }
  }
  if (fields.length)
    throw new Error(
      `Question ${questions.length + 1} is missing answer or Correct: lines.`,
    )
  return questions
}

async function extractPdf(file) {
  const [{ getDocument, GlobalWorkerOptions }, { default: workerUrl }] =
    await Promise.all([
      import('pdfjs-dist'),
      import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
    ])
  GlobalWorkerOptions.workerSrc = workerUrl
  const task = getDocument({
    data: await file.arrayBuffer(),
    isEvalSupported: false,
  })
  task.onPassword = () => {
    void task.destroy().catch(() => {})
  }
  try {
    const pdf = await task.promise
    if (pdf.numPages > 40) throw new Error('Use a PDF with up to 40 pages.')
    const pages = []
    for (let index = 1; index <= pdf.numPages; index++) {
      const page = await pdf.getPage(index)
      const content = await page.getTextContent()
      const parts = []
      let previousY
      for (const item of content.items) {
        if (!('str' in item)) continue
        const y = item.transform[5]
        if (previousY !== undefined && Math.abs(y - previousY) > 2)
          parts.push('\n')
        parts.push(item.str)
        if (item.hasEOL) parts.push('\n')
        previousY = y
      }
      pages.push(parts.join(''))
    }
    const text = pages.join('\n')
    if (!text.trim())
      throw new Error(
        'This PDF has no selectable text. Use an exported text PDF, Excel, or CSV.',
      )
    return text
  } finally {
    await task.destroy()
  }
}

export async function importQuestions(file) {
  if (file.size > maxFileBytes) throw new Error('Choose a file up to 5 MB.')
  const extension = file.name.split('.').pop()?.toLowerCase()
  let questions
  if (extension === 'xlsx') {
    const { readSheet } = await import('read-excel-file/browser')
    let rows
    try {
      rows = await readSheet(file)
    } catch {
      throw new Error(
        'Could not read this Excel workbook. Save it as .xlsx or CSV and try again.',
      )
    }
    questions = rowsToQuestions(rows)
  } else if (extension === 'csv') {
    const { default: Papa } = await import('papaparse')
    const { data, errors } = Papa.parse(await file.text(), {
      skipEmptyLines: 'greedy',
    })
    if (
      errors.some(
        (error) =>
          error.code === 'MissingQuotes' || error.code === 'InvalidQuotes',
      )
    )
      throw new Error(
        'This CSV has invalid quotation marks. Try exporting it again from your spreadsheet.',
      )
    questions = rowsToQuestions(data)
  } else if (extension === 'pdf') {
    questions = textToQuestions(await extractPdf(file))
  } else if (extension === 'txt') {
    questions = textToQuestions(await file.text())
  } else {
    throw new Error('Choose a .xlsx, .csv, .pdf, or .txt file.')
  }
  const result = validateQuestions(questions)
  if (result.error) throw new Error(result.error)
  return result.questions
}
