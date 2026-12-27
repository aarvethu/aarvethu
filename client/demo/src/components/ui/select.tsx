"use client";

import * as React from "react";
import * as PopoverPrimitive from "@radix-ui/react-popover";
import { Check, ChevronDown } from "lucide-react";

import { cn } from "@/lib/utils";
import { portalSurfaceAttr, usePortalSurface } from "@/components/ui/portal-surface";
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "@/components/ui/command";

type SelectContextValue = {
  value: string;
  labels: Map<string, string>;
  listboxId: string;
  open: boolean;
  setOpen: (open: boolean) => void;
  disabled?: boolean;
  change: (value: string) => void;
};

const SelectContext = React.createContext<SelectContextValue | null>(null);

function useSelectContext() {
  const ctx = React.useContext(SelectContext);
  if (!ctx) throw new Error("Select components must be used within <Select>");
  return ctx;
}

function nodeText(node: React.ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(nodeText).join("");
  if (React.isValidElement(node)) {
    return nodeText((node.props as { children?: React.ReactNode }).children);
  }
  return "";
}

function collectItems(children: React.ReactNode, out: Map<string, string>) {
  React.Children.forEach(children, (child) => {
    if (!React.isValidElement(child)) return;
    if (child.type === SelectItem) {
      const props = child.props as { value?: string; children?: React.ReactNode };
      if (typeof props.value === "string") out.set(props.value, nodeText(props.children));
      return;
    }
    if (child.type === SelectContent || child.type === SelectGroup || child.type === React.Fragment) {
      collectItems((child.props as { children?: React.ReactNode }).children, out);
    }
  });
}

type SelectProps = {
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  disabled?: boolean;
  children: React.ReactNode;
};

const Select: React.FC<SelectProps> = ({ value, defaultValue, onValueChange, disabled, children }) => {
  const [uncontrolled, setUncontrolled] = React.useState(defaultValue ?? "");
  const current = value !== undefined ? value : uncontrolled;
  const [open, setOpen] = React.useState(false);
  const listboxId = React.useId();

  const labels = React.useMemo(() => {
    const map = new Map<string, string>();
    React.Children.forEach(children, (child) => {
      if (React.isValidElement(child) && child.type === SelectContent) {
        collectItems((child.props as { children?: React.ReactNode }).children, map);
      }
    });
    return map;
  }, [children]);

  const change = React.useCallback(
    (next: string) => {
      if (value === undefined) setUncontrolled(next);
      onValueChange?.(next);
      setOpen(false);
    },
    [value, onValueChange],
  );

  return (
    <SelectContext.Provider value={{ value: current, labels, listboxId, open, setOpen, disabled, change }}>
      <PopoverPrimitive.Root open={open} onOpenChange={(next) => { if (!disabled) setOpen(next); }}>
        {children}
      </PopoverPrimitive.Root>
    </SelectContext.Provider>
  );
};

const SelectGroup = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={cn("py-1", className)} {...props} />
);

const SelectValue = React.forwardRef<
  HTMLSpanElement,
  React.HTMLAttributes<HTMLSpanElement> & { placeholder?: string }
>(({ placeholder, className, ...props }, ref) => {
  const { value, labels } = useSelectContext();
  const label = value === "" ? placeholder : labels.get(value) ?? value;
  return (
    <span ref={ref} className={cn("min-w-0 flex-1 truncate text-left", className)} {...props}>
      {label}
    </span>
  );
});
SelectValue.displayName = "SelectValue";

const SelectTrigger = React.forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement>
>(({ className, children, onKeyDown, ...props }, ref) => {
  const { open, setOpen, disabled, listboxId } = useSelectContext();
  return (
    <PopoverPrimitive.Trigger asChild>
      <button
        ref={ref}
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-haspopup="listbox"
        disabled={disabled}
        onKeyDown={(event) => {
          onKeyDown?.(event);
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setOpen(true);
          }
        }}
        className={cn(
          "flex h-9 w-full items-center justify-between gap-2 whitespace-nowrap rounded-md border border-field-border bg-field px-3 py-2 text-sm text-field-foreground shadow-xs transition-colors hover:border-ring/60 focus:outline-hidden focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:cursor-not-allowed disabled:bg-disabled disabled:text-disabled-foreground",
          className,
        )}
        {...props}
      >
        {children}
        <ChevronDown className="h-4 w-4 shrink-0 opacity-50" />
      </button>
    </PopoverPrimitive.Trigger>
  );
});
SelectTrigger.displayName = "SelectTrigger";

const SelectContent = React.forwardRef<
  React.ElementRef<typeof PopoverPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof PopoverPrimitive.Content> & {
    position?: "popper" | "item-aligned";
  }
>(({ className, children, position: _position, ...props }, ref) => {
  const { listboxId } = useSelectContext();
  const surface = usePortalSurface();
  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Content
        ref={ref}
        {...portalSurfaceAttr(surface)}
        align="start"
        sideOffset={4}
        collisionPadding={8}
        className={cn(
          "z-[60] w-[var(--radix-popover-trigger-width)] min-w-[10rem] overflow-hidden rounded-md border border-field-border bg-field p-0 text-field-foreground shadow-md outline-none",
          className,
        )}
        {...props}
      >
        <Command className="flex flex-col bg-field">
          <CommandInput placeholder="Search…" aria-label="Search options" autoFocus />
          <CommandList id={listboxId} className="max-h-64 p-1">
            <CommandEmpty className="py-4 text-center text-sm text-disabled-foreground">
              No matches found.
            </CommandEmpty>
            {children}
          </CommandList>
        </Command>
      </PopoverPrimitive.Content>
    </PopoverPrimitive.Portal>
  );
});
SelectContent.displayName = "SelectContent";

const SelectLabel = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn("px-2 py-1.5 text-xs font-medium text-muted-foreground", className)}
    {...props}
  />
));
SelectLabel.displayName = "SelectLabel";

const SelectItem = React.forwardRef<
  React.ElementRef<typeof CommandItem>,
  Omit<React.ComponentPropsWithoutRef<typeof CommandItem>, "value" | "onSelect" | "disabled"> & {
    value: string;
    disabled?: boolean;
  }
>(({ value, className, children, disabled, ...props }, ref) => {
  const { value: current, change } = useSelectContext();
  const selected = current === value;
  const label = nodeText(children);
  return (
    <CommandItem
      ref={ref}
      value={`${label} ${value}`}
      disabled={disabled}
      onSelect={() => {
        if (!disabled) change(value);
      }}
      className={cn(
        "flex w-full cursor-pointer select-none items-center justify-between gap-2 rounded-sm px-2 py-1.5 text-sm data-[selected=true]:bg-accent data-[selected=true]:text-accent-foreground data-[disabled=true]:pointer-events-none data-[disabled=true]:opacity-50",
        className,
      )}
      {...props}
    >
      <span className="truncate">{children}</span>
      {selected && <Check className="h-4 w-4 shrink-0" />}
    </CommandItem>
  );
});
SelectItem.displayName = "SelectItem";

const SelectSeparator = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div ref={ref} className={cn("-mx-1 my-1 h-px bg-muted", className)} {...props} />
));
SelectSeparator.displayName = "SelectSeparator";

const SelectScrollUpButton = () => null;
SelectScrollUpButton.displayName = "SelectScrollUpButton";

const SelectScrollDownButton = () => null;
SelectScrollDownButton.displayName = "SelectScrollDownButton";

export {
  Select,
  SelectGroup,
  SelectValue,
  SelectTrigger,
  SelectContent,
  SelectLabel,
  SelectItem,
  SelectSeparator,
  SelectScrollUpButton,
  SelectScrollDownButton,
};
