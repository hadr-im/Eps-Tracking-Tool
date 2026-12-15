// ApprovedEpMobileCard — unified with the shared EpMobileCard shell so every
// EP page's mobile view reads the same way.

import {
  User,
  Phone,
  Building,
  MapPin,
  Briefcase,
  Hash,
  Calendar,
} from 'lucide-react';
import { StatusBadgeCell } from '@/components/crm/cells/StatusBadgeCell';
import { DateCell }        from '@/components/crm/cells/DateCell';
import {
  EpMobileCard,
  EpSection,
  EpInfoRow,
} from '@/components/crm/EpMobileCard';
import type { ApprovedEp } from '@/types/approvedEp';
import type { EpStatus }   from '@/types/ep';
import { CommentsLink } from '@/components/comments/CommentMarks';
import type { DepartmentMember } from '@/services/departmentService';
import { MemberSelectCell } from './MemberSelectCell';

interface ApprovedEpMobileCardProps {
  ep: ApprovedEp;
  canComment: boolean;
  onCommentClick: (ep: ApprovedEp) => void;
  commentCount?: number;
  // Both given for roles that may assign; otherwise the member is plain text.
  departmentMembers?: DepartmentMember[];
  onReassign?: (epId: string, memberId: string) => void;
  isReassigning?: boolean;
}

export function ApprovedEpMobileCard({
  ep,
  canComment,
  onCommentClick,
  commentCount = 0,
  departmentMembers,
  onReassign,
  isReassigning,
}: ApprovedEpMobileCardProps) {
  const d = ep.approvedDetail;

  return (
    <EpMobileCard
      fullName={ep.fullName}
      id={ep.id}
      createdAt={ep.createdAtExpa}
      headerSub={<span>{ep.product}</span>}
      headerRight={<StatusBadgeCell status={ep.statusOnExpa as EpStatus} />}
      footer={
        canComment && <CommentsLink count={commentCount} onClick={() => onCommentClick(ep)} />
      }
    >
      <EpSection label="Contact" icon={User}>
        <EpInfoRow
          label="Member"
          icon={User}
          value={
            departmentMembers && onReassign ? (
              <MemberSelectCell
                members={departmentMembers}
                selectedId={ep.ownerId ?? null}
                onSelect={(memberId) => onReassign(ep.id, memberId)}
                disabled={isReassigning}
              />
            ) : (
              ep.memberName
            )
          }
        />
        <EpInfoRow label="Phone" icon={Phone} value={ep.phone} copyValue={ep.phone} />
      </EpSection>

      <EpSection label="Opportunity" icon={Briefcase}>
        <EpInfoRow label="Opportunity" icon={Briefcase} value={d?.opportunityTitle} />
        <EpInfoRow label="App ID" icon={Hash} value={d?.expaAppId} />
      </EpSection>

      <EpSection label="Hosting" icon={MapPin}>
        <EpInfoRow label="Hosting MC" icon={Building} value={d?.hostingMC} />
        <EpInfoRow label="Hosting LC" icon={MapPin} value={d?.hostingLC} />
      </EpSection>

      <EpSection label="Timeline" icon={Calendar}>
        <EpInfoRow label="Approval" icon={Calendar} value={d?.approvalDate ? <DateCell value={d.approvalDate} /> : null} />
        <EpInfoRow label="Realized" icon={Calendar} value={d?.realizedDate ? <DateCell value={d.realizedDate} /> : null} />
        <EpInfoRow label="Completed" icon={Calendar} value={d?.completedDate ? <DateCell value={d.completedDate} /> : null} />
        <EpInfoRow label="Finished" icon={Calendar} value={d?.finishedDate ? <DateCell value={d.finishedDate} /> : null} />
      </EpSection>

    </EpMobileCard>
  );
}
