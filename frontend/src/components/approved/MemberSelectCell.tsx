import { UserPlus } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/components/ui/select";
import { initialsFor } from "@/components/layout/UserAvatar";
import type { DepartmentMember } from "@/services/departmentService";

// Compact member select, shared by the Approved EPs table and its mobile cards.

export function MemberSelectCell({
  members,
  selectedId,
  onSelect,
  disabled,
}: {
  members: DepartmentMember[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  disabled?: boolean;
}) {
  const selected = selectedId ? members.find((m) => m.id === selectedId) : null;

  return (
    <Select
      value={selectedId ?? ''}
      onValueChange={(val) => val && onSelect(val)}
      disabled={disabled}
    >
      <SelectTrigger
        className="h-7 w-auto min-w-32 max-w-48 border rounded-lg px-2 gap-1.5 bg-transparent focus:ring-1 focus:ring-aiesec-blue/30 disabled:opacity-50"
      >
        {selected ? (
          <div className="flex items-center gap-1.5 overflow-hidden flex-1 min-w-0">
            <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-aiesec-blue/10 text-aiesec-blue font-semibold text-[9px]">
              {initialsFor(selected.fullName)}
            </span>
            <span className="truncate text-xs font-medium text-foreground">
              {selected.fullName}
            </span>
          </div>
        ) : (
          <div className="flex items-center gap-1.5 text-muted-foreground flex-1">
            <UserPlus size={12} strokeWidth={1.8} />
            <span className="text-xs">Assign</span>
          </div>
        )}
      </SelectTrigger>
      <SelectContent className="w-auto! min-w-40">
        {members.map((m) => (
          <SelectItem key={m.id} value={m.id} label={m.fullName}>
            <div className="flex items-center gap-2">
              <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-aiesec-blue/10 text-aiesec-blue font-semibold text-[9px]">
                {initialsFor(m.fullName)}
              </span>
              <span className="text-sm">{m.fullName}</span>
            </div>
          </SelectItem>
        ))}
        {members.length === 0 && (
          <div className="px-3 py-3 text-xs text-muted-foreground text-center">
            No members found
          </div>
        )}
      </SelectContent>
    </Select>
  );
}
