"use client";
import Link from "next/link";
import { FormEvent, useRef, useState } from "react";
import { useRecordQuery } from "../components/use-record-query";
import { RecordQueryFeedback } from "../components/record-query-feedback";
import { ProfilePhoto } from "./profile/profile-photo";
import { RecordReference } from "../components/record-reference";
type Profile = {
  externalId: string;
  fullName: string;
  address: string;
  status: string;
  photoUpdatedAt: string | null;
  canViewIdCard: boolean;
  user: {
    email: string;
    mobile: string;
    emailVerifiedAt: string | null;
    mobileVerifiedAt: string | null;
  };
  coordinator: { member: { fullName: string }; referralCode: string } | null;
};
type Coordinator = { externalId: string; member: { fullName: string }; referralCode: string };
export function MemberProfile({
  summary = false,
  coordinatorOnly = false,
}: {
  summary?: boolean;
  coordinatorOnly?: boolean;
}) {
  const profileQuery = useRecordQuery<Profile>("/api/member/profile");
  const profile = profileQuery.data;
  const choicesQuery = useRecordQuery<Coordinator[]>(
    coordinatorOnly ? "/api/member/coordinator" : null,
  );
  const choices = choicesQuery.data ?? [];
  const commandLock = useRef(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const save = async (event: FormEvent<HTMLFormElement>, coordinator: boolean) => {
    event.preventDefault();
    if (commandLock.current || !profileQuery.ready || (coordinator && !choicesQuery.ready)) return;
    commandLock.current = true;
    const form = new FormData(event.currentTarget);
    setBusy(true);
    try {
      const response = await fetch(
        coordinator ? "/api/member/coordinator" : "/api/member/profile",
        {
          method: coordinator ? "POST" : "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(
            coordinator
              ? { coordinatorExternalId: form.get("coordinator"), reason: form.get("reason") }
              : { fullName: form.get("fullName"), address: form.get("address") },
          ),
        },
      );
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Change denied");
      setMessage(
        coordinator
          ? "Coordinator changed. Both Coordinators were notified and assignment history was preserved."
          : "Profile updated.",
      );
      await profileQuery.refresh();
      if (coordinator) await choicesQuery.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Update failed");
    } finally {
      commandLock.current = false;
      setBusy(false);
    }
  };
  return (
    <article className={summary ? "member-identity" : undefined}>
      {summary ? (
        <div className="member-identity-heading">
          <h2>{profile?.fullName ?? "My membership"}</h2>
          {profile && <span className="access-pill">{profile.status.toLowerCase()}</span>}
        </div>
      ) : (
        <h2>{coordinatorOnly ? "Assignment" : "Personal details"}</h2>
      )}
      {message && <p role="status">{message}</p>}
      <RecordQueryFeedback {...profileQuery} label="profile" retry={profileQuery.refresh} />
      {coordinatorOnly && (
        <RecordQueryFeedback
          {...choicesQuery}
          label="active Coordinators"
          retry={choicesQuery.refresh}
        />
      )}
      {profile ? (
        <>
          {!summary && (
            <p>Coordinator: {profile.coordinator?.member.fullName ?? "Foundation Admin"}</p>
          )}
          {summary ? (
            <>
              <Link
                href={
                  !profile.canViewIdCard
                    ? "/member/dues"
                    : profile.photoUpdatedAt
                      ? "/member/id-card"
                      : "/member/profile"
                }
              >
                {!profile.canViewIdCard
                  ? "Complete membership payment →"
                  : profile.photoUpdatedAt
                    ? "View member ID card →"
                    : "Add a profile photo →"}
              </Link>
            </>
          ) : coordinatorOnly ? (
            <form onSubmit={(event) => void save(event, true)}>
              <label>
                Choose an active Coordinator
                <select name="coordinator" required>
                  <option value="">Select Coordinator</option>
                  {choices.map((choice) => (
                    <option key={choice.externalId} value={choice.externalId}>
                      {choice.member.fullName} · {choice.referralCode}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Reason for change
                <textarea name="reason" minLength={3} maxLength={1000} required />
              </label>
              <button disabled={busy || !choicesQuery.ready || !choices.length}>
                Change Coordinator
              </button>
              {choicesQuery.ready && !choices.length && (
                <p>No active Coordinators are available. Contact the Foundation for assignment.</p>
              )}
            </form>
          ) : (
            <>
              <ProfilePhoto
                fullName={profile.fullName}
                photoUpdatedAt={profile.photoUpdatedAt}
                canViewIdCard={profile.canViewIdCard}
                onPhotoChanged={(updatedAt) => {
                  setMessage(updatedAt ? "Profile photo saved." : "Profile photo removed.");
                  void profileQuery.refresh();
                }}
              />
              <RecordReference kind="MEM" externalId={profile.externalId} label="Member ID" />
              <p>
                Email: {profile.user.email} ·{" "}
                {profile.user.emailVerifiedAt ? "Verified" : "Verification pending"}
              </p>
              <p>
                Mobile: {profile.user.mobile} ·{" "}
                {profile.user.mobileVerifiedAt ? "Verified" : "Verification pending"}
              </p>
              <form onSubmit={(event) => void save(event, false)}>
                <label>
                  Full name
                  <input
                    key={profile.fullName}
                    name="fullName"
                    defaultValue={profile.fullName}
                    minLength={2}
                    maxLength={160}
                    required
                  />
                </label>
                <label>
                  Address
                  <textarea
                    key={profile.address}
                    name="address"
                    defaultValue={profile.address}
                    minLength={5}
                    maxLength={1000}
                    required
                  />
                </label>
                <button disabled={busy}>Save profile</button>
              </form>
            </>
          )}
        </>
      ) : null}
    </article>
  );
}
