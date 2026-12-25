import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";

export type TabItem = { id: string; label: string; count?: number };

type Props = {
  tabs: TabItem[];
  value: string;
  onChange: (id: string) => void;
  label: string;
};

/** Tab bar with a pill that slides to the selected tab. Styled in styles/tabs.css. */
export function AnimatedTabs({ tabs, value, onChange, label }: Props) {
  const listRef = useRef<HTMLElement>(null);
  const [pill, setPill] = useState<CSSProperties>();

  // Measure on every render (labels and counts can change) and whenever the bar resizes.
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const measure = () => {
      const tab = list.querySelector<HTMLElement>('[aria-current="page"]');
      if (!tab) return;
      const next = { width: tab.offsetWidth, height: tab.offsetHeight, transform: `translate(${tab.offsetLeft}px, ${tab.offsetTop}px)` };
      setPill((old) => old && old.width === next.width && old.height === next.height && old.transform === next.transform ? old : next);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    list.querySelectorAll("button").forEach((button) => observer.observe(button));
    return () => observer.disconnect();
  });

  return (
    <nav ref={listRef} className="scag-tabs" aria-label={label}>
      {pill && <span className="scag-tabs__indicator" aria-hidden="true" style={pill} />}
      {tabs.map((tab) => (
        <button key={tab.id} type="button" className="scag-tabs__tab" aria-current={tab.id === value ? "page" : undefined} onClick={() => onChange(tab.id)}>
          {tab.label}
          {tab.count !== undefined && <span className="scag-tabs__count">{tab.count}</span>}
        </button>
      ))}
    </nav>
  );
}
