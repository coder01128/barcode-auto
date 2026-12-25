/** Check digit for EAN-8, UPC-A, EAN-13 and ITF-14. Pass the number without it.
    The weights run 3, 1, 3, 1... from the right, so the length sets which digit
    starts on 3: the first one in UPC-A, the second one in EAN-13. */
export function checkDigit(digits) {
  let sum = 0
  for (let i = 0; i < digits.length; i++) {
    sum += Number(digits[digits.length - 1 - i]) * (i % 2 === 0 ? 3 : 1)
  }
  return String((10 - (sum % 10)) % 10)
}

export function hasValidCheckDigit(code) {
  return checkDigit(code.slice(0, -1)) === code.slice(-1)
}
