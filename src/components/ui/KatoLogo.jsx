// Kató brand mark: the orange bookmark ribbon (a place kept in a book) beside the name, set in the bundled UI font
const FONT = '"Atkinson Hyperlegible Next Variable", system-ui, sans-serif'
const RIBBON = "#FF5017"
export const WORDMARK_WIDTH = 254 // viewBox width, measured from the rendered text in Chromium

export const KatoLogo = ({ variant = "full", className = "", alt = "Kató" }) => {
  if (variant === "full") {
    return (
      <svg xmlns="http://www.w3.org/2000/svg" viewBox={`0 0 ${WORDMARK_WIDTH} 100`} className={className} role="img" aria-label={alt}>
        <polygon points="0,4 30,4 30,100 15,84 0,100" fill={RIBBON} />
        <text x="48" y="80" fontFamily={FONT} fontSize="92" fontWeight="800" fill="currentColor">Kató</text>
      </svg>
    )
  }
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 72 100" className={className} role="img" aria-label={alt}>
      <polygon points="0,0 72,0 72,100 36,80 0,100" fill={RIBBON} />
      <text x="36" y="58" textAnchor="middle" fontFamily={FONT} fontSize="58" fontWeight="800" fill="#fff">K</text>
    </svg>
  )
}

export default KatoLogo
