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
  const formatted = animated.toLocaleString(undefined, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });

  return (
    <span className={`scag-counter ${className}`.trim()}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}
