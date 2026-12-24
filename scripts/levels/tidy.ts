/** How a level file is written: short objects and lists stay on one line, so a diff shows what moved. */
export const tidy = (value: unknown) => {
  let text = JSON.stringify(value,null,2), before = ''
  while (before !== text) {
    before = text
    text = text.replace(/([[{])\n\s+([^[\]{}]{1,110}?)\n\s*([\]}])/g,(_,open: string,body: string,close: string) => open+body.replace(/\s*\n\s*/g,' ')+close)
  }
  return text+'\n'
}
