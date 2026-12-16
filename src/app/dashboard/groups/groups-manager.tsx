"use client";

import { useState } from "react";
import { createGroup, updateGroup, deleteGroup } from "./actions";
import { OrgMembersPicker } from "../org-members-picker";
import { ToastForm } from "../toast-form";
import { DeleteWithCodeButton } from "../delete-with-code-button";
import { MemberChip } from "../avatar";
import type { OrgMember } from "../get-org-members";

export type Group = { id: string; name: string; memberIds: string[] };

function GroupForm({
  group,
  allMembers,
  onDone,
}: {
  group?: Group;
  allMembers: OrgMember[];
  onDone: () => void;
}) {
  const isEdit = !!group;

  async function handleSubmit(formData: FormData) {
    const result = isEdit ? await updateGroup(formData) : await createGroup(formData);
    if (!result?.error) onDone();
    return result;
  }

  return (
    <ToastForm
      action={handleSubmit}
      successMessage={isEdit ? "Grupė atnaujinta" : "Grupė sukurta"}
      className="space-y-3"
    >
      {isEdit && <input type="hidden" name="group_id" value={group.id} />}

      <div>
        <label className="field-label">Pavadinimas</label>
        <input
          type="text"
          name="name"
          required
          defaultValue={group?.name ?? ""}
          className="field-input"
        />
      </div>

      <div>
        <label className="field-label">Nariai</label>
        <OrgMembersPicker
          name="member_ids"
          members={allMembers}
          defaultSelected={group?.memberIds ?? []}
        />
      </div>

      <div className="flex justify-end gap-2">
        <button type="button" onClick={onDone} className="btn-secondary btn-sm">
          Atšaukti
        </button>
        <button type="submit" className="btn-primary btn-sm">
          {isEdit ? "Išsaugoti" : "Sukurti"}
        </button>
      </div>
    </ToastForm>
  );
}

export function GroupsManager({
  groups,
  allMembers,
  canManage,
}: {
  groups: Group[];
  allMembers: OrgMember[];
  canManage: boolean;
}) {
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const memberById = Object.fromEntries(allMembers.map((m) => [m.id, m]));

  return (
    <div className="space-y-4">
      {canManage && (
        <div className="card p-5">
          {creating ? (
            <GroupForm allMembers={allMembers} onDone={() => setCreating(false)} />
          ) : (
            <button
              type="button"
              onClick={() => setCreating(true)}
              className="btn-primary"
            >
              + Nauja grupė
            </button>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {groups.map((group) => (
          <div key={group.id} className="card p-5">
            {editingId === group.id ? (
              <GroupForm
                group={group}
                allMembers={allMembers}
                onDone={() => setEditingId(null)}
              />
            ) : (
              <>
                <div className="flex items-center justify-between">
                  <p className="font-semibold text-navy-950">{group.name}</p>
                  {canManage && (
                    <div className="flex gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => setEditingId(group.id)}
                        className="text-navy-950/50 hover:text-navy-950"
                      >
                        Redaguoti
                      </button>
                      <ToastForm
                        action={deleteGroup}
                        successMessage="Grupė ištrinta"
                      >
                        <input type="hidden" name="group_id" value={group.id} />
                        <DeleteWithCodeButton
                          confirmText={`Užduotys, priskirtos grupei „${group.name}", liks be priskyrimo.`}
                          confirmValue={group.name}
                          className="text-red-600 hover:underline"
                        >
                          Ištrinti
                        </DeleteWithCodeButton>
                      </ToastForm>
                    </div>
                  )}
                </div>

                <div className="mt-2 flex flex-wrap gap-1">
                  {group.memberIds.length === 0 && (
                    <span className="text-xs text-navy-950/40">Narių nėra</span>
                  )}
                  {group.memberIds.map((id) => {
                    const member = memberById[id];
                    return (
                      <span key={id} className="badge bg-navy-50 text-navy-700">
                        {member ? (
                          <MemberChip
                            id={member.id}
                            email={member.email}
                            fullName={member.full_name}
                            avatarUrl={member.avatar_url}
                            size={16}
                          />
                        ) : (
                          id
                        )}
                      </span>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        ))}

        {groups.length === 0 && (
          <div className="card col-span-full p-8 text-center text-sm text-navy-950/50">
            Grupių dar nėra.
          </div>
        )}
      </div>
    </div>
  );
}
