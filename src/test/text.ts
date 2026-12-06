import type { MatcherFunction } from "@testing-library/react";

/**
 * Matches the element whose whole text is `expected`, even when the text is split across elements, like a Count inside
 * "5 joined". Only the innermost such element matches, so a regex doesn't also match every ancestor.
 */
export function wholeText(expected: string | RegExp): MatcherFunction {
  const matches = (value: string) => typeof expected === "string" ? value === expected : expected.test(value);
  return (_content, element) => {
    if (!element || !matches(element.textContent ?? "")) return false;
    return !Array.from(element.children).some((child) => matches(child.textContent ?? ""));
  };
}
