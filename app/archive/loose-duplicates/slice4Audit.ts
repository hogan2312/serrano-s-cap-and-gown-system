export function runSlice4Audit() {
  const issues: string[] = [];

  if (document.documentElement.scrollWidth > window.innerWidth) {
    issues.push(
      `Horizontal overflow at ${window.innerWidth}px: scrollWidth=${document.documentElement.scrollWidth}`,
    );
  }

  document.querySelectorAll<HTMLElement>('[style*="sticky"], .sticky, .data-table__sticky-col').forEach(
    (el) => {
      let parent = el.parentElement;
      while (parent) {
        const overflow = getComputedStyle(parent).overflow;
        if (overflow === 'hidden' || overflow === 'auto' || overflow === 'scroll') {
          issues.push(`Sticky ancestor has overflow=${overflow}`);
          break;
        }
        parent = parent.parentElement;
      }
    },
  );

  document.querySelectorAll<HTMLElement>('.data-table__actions :is(button, a)').forEach((el) => {
    const rect = el.getBoundingClientRect();
    if (rect.width < 44 || rect.height < 44) {
      issues.push(`Touch target <44px: ${Math.round(rect.width)}x${Math.round(rect.height)}`);
    }
  });

  return issues;
}
