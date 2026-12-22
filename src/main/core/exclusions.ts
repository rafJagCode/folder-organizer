import { DEFAULT_EXCLUSIONS } from '@shared/constants'

function matchesWildcard(name: string, pattern: string): boolean {
  let nameIndex = 0
  let patternIndex = 0
  let lastStar = -1
  let starEnd = 0

  while (nameIndex < name.length) {
    const token = pattern[patternIndex]
    if (token === '*') {
      lastStar = patternIndex++
      starEnd = nameIndex
    } else if (token === '?' || token === name[nameIndex]) {
      patternIndex++
      nameIndex++
    } else if (lastStar !== -1) {
      // Extend the last star's match by one character and retry the suffix.
      patternIndex = lastStar + 1
      nameIndex = ++starEnd
    } else {
      return false
    }
  }

  while (pattern[patternIndex] === '*') patternIndex++
  return patternIndex === pattern.length
}

export function createExclusionMatcher(exclusions: string[]): (name: string) => boolean {
  const exactNames = new Set<string>()
  const wildcards: string[] = []
  for (const exclusion of [...DEFAULT_EXCLUSIONS, ...exclusions]) {
    const pattern = exclusion.toLowerCase()
    if (/[*?]/.test(pattern)) wildcards.push(pattern)
    else exactNames.add(pattern)
  }

  return (name) => {
    const lowerName = name.toLowerCase()
    return exactNames.has(lowerName) || wildcards.some(pattern => matchesWildcard(lowerName, pattern))
  }
}
