import { useAnimatedNumber } from "../../hooks/useAnimatedNumber";

type Props = {
  value: number;
  prefix?: string;
  suffix?: string;
  decimals?: number;
  className?: string;
};

export function AnimatedCounter({ value, prefix = "", suffix = "", decimals = 0, className = "" }: Props) {
  const animated = useAnimatedNumber(value);
  const formatted = Math.abs(animated).toLocaleString(undefined, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });

  return (
    <span className={`scag-counter ${className}`.trim()}>
      {animated < 0 && Number(animated.toFixed(decimals)) !== 0 ? "-" : ""}
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}
