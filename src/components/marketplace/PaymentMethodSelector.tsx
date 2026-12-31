import { CreditCard, Smartphone } from "lucide-react";
import { useId } from "react";

export type MarketplacePaymentMethod = "card" | "mobile_money";

type Props = {
  method: MarketplacePaymentMethod | null;
  onMethodChange: (method: MarketplacePaymentMethod) => void;
  phone: string;
  onPhoneChange: (phone: string) => void;
  disabled?: boolean;
};

export default function PaymentMethodSelector({ method, onMethodChange, phone, onPhoneChange, disabled = false }: Props) {
  const groupId = useId();
  const options = [
    { value: "card" as const, label: "Bank card", detail: "Pay using your card", icon: CreditCard },
    { value: "mobile_money" as const, label: "Mobile Money", detail: "Approve payment on your phone", icon: Smartphone },
  ];
  return <fieldset disabled={disabled} className="min-w-0">
    <legend className="mb-3 text-sm font-bold text-brand-navy">Choose payment method</legend>
    <div className="grid gap-2">
      {options.map(({ value, label, detail, icon: Icon }) => <label key={value} className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition focus-within:ring-2 focus-within:ring-brand-primary ${method === value ? "border-brand-primary bg-brand-soft text-brand-link" : "border-slate-300 bg-white text-slate-700 hover:border-brand-primary"}`}>
        <input type="radio" name={groupId} value={value} checked={method === value} onChange={() => onMethodChange(value)} required className="shrink-0 accent-brand-primary"/>
        <Icon size={22} className="shrink-0" aria-hidden="true"/>
        <span className="min-w-0"><span className="block text-sm font-bold">{label}</span><span className="mt-0.5 block text-xs text-slate-600">{detail}</span></span>
      </label>)}
    </div>
    {method === "mobile_money" && <label className="mt-4 grid gap-2 text-sm font-semibold text-slate-700">
      Mobile Money number
      <input type="tel" inputMode="tel" autoComplete="tel" required value={phone} onChange={event => onPhoneChange(event.target.value)} className="input" placeholder="2567XXXXXXXX"/>
    </label>}
  </fieldset>;
}
