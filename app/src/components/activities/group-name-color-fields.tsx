import { useId, useState } from "react";
import { Check, SlidersHorizontal } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { getContrastColor, hexToHsl, hslToHex } from "@/lib/color-utils";
import { cn } from "@/lib/utils";

const PROJECT_COLOR_PRESETS = [
  "#3e6656",
  "#c26e52",
  "#c9973e",
  "#4479a7",
  "#8677aa",
  "#6f997a",
  "#3a8a87",
  "#d47d3b",
  "#c46878",
  "#85557d",
  "#687682",
] as const;

interface GroupNameColorFieldsProps {
  name: string;
  color: string;
  onNameChange: (name: string) => void;
  onColorChange: (color: string) => void;
  sectionLabelClassName: string;
  nameInputClassName: string;
  nameInputAutoFocus?: boolean;
  nameInputMaxLength?: number;
}

export function GroupNameColorFields({
  name,
  color,
  onNameChange,
  onColorChange,
  sectionLabelClassName,
  nameInputClassName,
  nameInputAutoFocus = false,
  nameInputMaxLength,
}: GroupNameColorFieldsProps) {
  const fieldId = useId();
  const nameInputId = `${fieldId}-name`;
  const hueInputId = `${fieldId}-hue`;
  const saturationInputId = `${fieldId}-saturation`;
  const lightnessInputId = `${fieldId}-lightness`;
  const normalized = color.toLowerCase();
  const isPreset = (PROJECT_COLOR_PRESETS as readonly string[]).includes(
    normalized
  );
  const [customOpen, setCustomOpen] = useState(!isPreset);
  const hsl = hexToHsl(color);
  const contrast = getContrastColor(color);

  const updateHsl = (h: number, s: number, l: number) => {
    onColorChange(hslToHex(h, s, l));
  };

  return (
    <>
      <div className="space-y-3">
        <Label htmlFor={nameInputId} className={sectionLabelClassName}>
          Name
        </Label>
        <Input
          id={nameInputId}
          type="text"
          value={name}
          onChange={(event) => onNameChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              event.currentTarget.blur();
            }
          }}
          placeholder="e.g. Health, Work, Personal..."
          className={nameInputClassName}
          autoFocus={nameInputAutoFocus}
          maxLength={nameInputMaxLength}
          required
        />
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <p className={sectionLabelClassName}>Color</p>
          <span
            className="inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold tabular-nums ring-1 ring-inset ring-foreground/15"
            style={{ backgroundColor: color, color: contrast }}
            aria-label="Selected color preview"
          >
            Aa · {normalized}
          </span>
        </div>

        <div className="grid grid-cols-6 justify-items-center gap-x-1 gap-y-2 p-0.5">
          {PROJECT_COLOR_PRESETS.map((preset) => {
            const active = normalized === preset;
            const checkColor = getContrastColor(preset);
            return (
              <Button
                key={preset}
                type="button"
                variant="bare"
                onClick={() => onColorChange(preset)}
                aria-label={`Color ${preset}`}
                aria-pressed={active}
                className="grid aspect-square w-full max-w-9 grid-cols-[minmax(0,1fr)] place-items-center rounded-full p-0"
              >
                <span
                  className={cn(
                    "grid aspect-square w-[88%] place-items-center rounded-full ring-1 ring-inset ring-foreground/15 transition-transform hover:scale-105",
                    active && "outline outline-2 outline-offset-2 outline-foreground"
                  )}
                  style={{ backgroundColor: preset, color: checkColor }}
                >
                  {active ? (
                    <Check className="h-4 w-4 stroke-[3]" aria-hidden />
                  ) : null}
                </span>
              </Button>
            );
          })}

          <Button
            type="button"
            variant="bare"
            onClick={() => setCustomOpen((open) => !open)}
            aria-label="Custom color"
            aria-expanded={customOpen}
            aria-pressed={!isPreset}
            className="grid aspect-square w-full max-w-9 grid-cols-[minmax(0,1fr)] place-items-center rounded-full p-0"
          >
            <span
              className={cn(
                "grid aspect-square w-[88%] place-items-center rounded-full ring-1 ring-inset ring-foreground/15 transition-transform hover:scale-105",
                !isPreset &&
                  "outline outline-2 outline-offset-2 outline-foreground"
              )}
              style={
                !isPreset
                  ? { backgroundColor: color, color: contrast }
                  : {
                      background:
                        "conic-gradient(from 180deg,#d46a6a,#d8a14c,#7ea466,#4c9699,#5f82c4,#9572b8,#d46a6a)",
                      color: "#fffdf7",
                    }
              }
            >
              <SlidersHorizontal
                className={cn(
                  "h-3.5 w-3.5 stroke-[2.3]",
                  isPreset && "drop-shadow-[0_1px_1px_rgba(0,0,0,0.45)]"
                )}
                aria-hidden
              />
            </span>
          </Button>
        </div>

        {customOpen ? (
          <div className="space-y-3 rounded-xl border border-border bg-muted/45 px-3.5 py-3">
            <div className="space-y-2">
              <div className="flex justify-between text-xs text-muted-foreground">
                <Label
                  htmlFor={hueInputId}
                  className="text-xs font-medium leading-normal text-muted-foreground"
                >
                  Hue
                </Label>
                <span className="font-semibold tabular-nums text-foreground">
                  {hsl[0]}°
                </span>
              </div>
              <div className="relative flex h-3 items-center rounded-full ring-1 ring-inset ring-foreground/15">
                <div
                  className="absolute inset-0 rounded-full"
                  style={{
                    background:
                      "linear-gradient(to right,hsl(0,72%,55%),hsl(60,72%,52%),hsl(120,52%,48%),hsl(180,58%,46%),hsl(240,62%,58%),hsl(300,58%,55%),hsl(360,72%,55%))",
                  }}
                />
                <input
                  id={hueInputId}
                  type="range"
                  min={0}
                  max={360}
                  step={5}
                  value={hsl[0]}
                  onChange={(event) =>
                    updateHsl(+event.target.value, hsl[1], hsl[2])
                  }
                  className="relative h-5 w-full cursor-pointer appearance-none rounded-full bg-transparent [&::-moz-range-thumb]:h-[18px] [&::-moz-range-thumb]:w-[18px] [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-foreground [&::-moz-range-thumb]:bg-card [&::-moz-range-thumb]:shadow [&::-webkit-slider-thumb]:h-[18px] [&::-webkit-slider-thumb]:w-[18px] [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-foreground [&::-webkit-slider-thumb]:bg-card [&::-webkit-slider-thumb]:shadow"
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex justify-between text-xs text-muted-foreground">
                <Label
                  htmlFor={saturationInputId}
                  className="text-xs font-medium leading-normal text-muted-foreground"
                >
                  Saturation
                </Label>
                <span className="font-semibold tabular-nums text-foreground">
                  {hsl[1]}%
                </span>
              </div>
              <div className="relative flex h-3 items-center rounded-full ring-1 ring-inset ring-foreground/15">
                <div
                  className="absolute inset-0 rounded-full"
                  style={{
                    background: `linear-gradient(to right, hsl(${hsl[0]},0%,${hsl[2]}%), hsl(${hsl[0]},100%,${hsl[2]}%))`,
                  }}
                />
                <input
                  id={saturationInputId}
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={hsl[1]}
                  onChange={(event) =>
                    updateHsl(hsl[0], +event.target.value, hsl[2])
                  }
                  className="relative h-5 w-full cursor-pointer appearance-none rounded-full bg-transparent [&::-moz-range-thumb]:h-[18px] [&::-moz-range-thumb]:w-[18px] [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-foreground [&::-moz-range-thumb]:bg-card [&::-moz-range-thumb]:shadow [&::-webkit-slider-thumb]:h-[18px] [&::-webkit-slider-thumb]:w-[18px] [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-foreground [&::-webkit-slider-thumb]:bg-card [&::-webkit-slider-thumb]:shadow"
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex justify-between text-xs text-muted-foreground">
                <Label
                  htmlFor={lightnessInputId}
                  className="text-xs font-medium leading-normal text-muted-foreground"
                >
                  Lightness
                </Label>
                <span className="font-semibold tabular-nums text-foreground">
                  {hsl[2]}%
                </span>
              </div>
              <div className="relative flex h-3 items-center rounded-full ring-1 ring-inset ring-foreground/15">
                <div
                  className="absolute inset-0 rounded-full"
                  style={{
                    background: `linear-gradient(to right, hsl(${hsl[0]},${hsl[1]}%,0%), hsl(${hsl[0]},${hsl[1]}%,50%), hsl(${hsl[0]},${hsl[1]}%,100%))`,
                  }}
                />
                <input
                  id={lightnessInputId}
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={hsl[2]}
                  onChange={(event) =>
                    updateHsl(hsl[0], hsl[1], +event.target.value)
                  }
                  className="relative h-5 w-full cursor-pointer appearance-none rounded-full bg-transparent [&::-moz-range-thumb]:h-[18px] [&::-moz-range-thumb]:w-[18px] [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-foreground [&::-moz-range-thumb]:bg-card [&::-moz-range-thumb]:shadow [&::-webkit-slider-thumb]:h-[18px] [&::-webkit-slider-thumb]:w-[18px] [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-foreground [&::-webkit-slider-thumb]:bg-card [&::-webkit-slider-thumb]:shadow"
                />
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </>
  );
}
