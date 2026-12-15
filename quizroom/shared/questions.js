export const maxQuestions = 100
export const maxQuestionLength = 500
export const maxOptionLength = 180
export const maxQuizTitleLength = 60

export function validateQuestions(questions) {
  if (
    !Array.isArray(questions) ||
    !questions.length ||
    questions.length > maxQuestions
  ) {
    return { error: `Include between 1 and ${maxQuestions} questions.` }
  }
  const cleaned = []
  for (const [index, row] of questions.entries()) {
    const question =
      typeof row?.question === 'string' ? row.question.trim() : ''
    const options = Array.isArray(row?.options)
      ? row.options.map((option) =>
          typeof option === 'string' ? option.trim() : '',
        )
      : []
    const correctIndex = row?.correctIndex
    const label = `Question ${index + 1}`
    if (!question || question.length > maxQuestionLength) {
      return { error: `${label} needs 1–${maxQuestionLength} characters.` }
    }
    if (
      options.length !== 4 ||
      options.some((option) => !option || option.length > maxOptionLength)
    ) {
      return {
        error: `${label} needs four answers of 1–${maxOptionLength} characters each.`,
      }
    }
    if (new Set(options.map((option) => option.toLowerCase())).size !== 4) {
      return { error: `${label} has duplicate answers.` }
    }
    if (
      !Number.isInteger(correctIndex) ||
      correctIndex < 0 ||
      correctIndex > 3
    ) {
      return { error: `${label} needs a correct answer from A to D.` }
    }
    cleaned.push({ question, options, correctIndex })
  }
  return { questions: cleaned }
}
