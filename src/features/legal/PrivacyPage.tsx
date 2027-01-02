// src/features/legal/PrivacyPage.tsx
import LegalLayout, {
  Section,
  Clause,
  List,
  OPERATOR_NAME,
  CONTACT_EMAIL,
  JURISDICTION,
  JURISDICTION_FR,
} from './LegalLayout';

/**
 * Drafted to Quebec's Act respecting the protection of personal information in
 * the private sector as amended by Law 25, and to PIPEDA. Every factual
 * assertion here describes the system as built — the categories in clause 3
 * are the columns in `supabase/migrations/`, and clause 5 is what
 * `src/lib/analytics.ts` and `0009_app_events.sql` actually record.
 *
 * If the schema changes, this document is part of the change. A privacy policy
 * that describes a previous version of the database is a misrepresentation,
 * not merely stale documentation. That obligation now applies twice:
 * `PrivacyEn` and `PrivacyFr` below carry identical clause numbers and must be
 * edited together — a clause changed in one language and not the other is a
 * document disagreeing with itself, and clause 16.1 tells the reader the
 * French text is the one that governs. Section 16 (Language) is additive at
 * the end, mirroring `TermsPage.tsx` clause 18, and exists for the same
 * reason: LegalLayout's LAST_UPDATED_EN/LAST_UPDATED_FR move together.
 *
 * Both say "Schedule Matcher", never "we" or "us" (Moss, 2026-12-31), and
 * clause 1.1 says who that is. Clause 11.4 goes as far as the law lets it:
 * Quebec's private sector act makes the operator answerable for information it
 * has others hold (ss. 1 and 3.1), so "Supabase is liable for breaches" would
 * be untrue. 8.4 says what is true instead. `documents.test.tsx` holds the two
 * languages to the same clauses.
 */
export function PrivacyEn() {
  return (
    <>
      <Section title="1. Introduction and Scope">
        <Clause n="1.1">
          This Privacy Policy (the &ldquo;Policy&rdquo;) governs the collection, use, communication,
          retention and destruction of personal information by Schedule Matcher in connection with
          the Schedule Matcher application and any associated websites and services (collectively,
          the &ldquo;Service&rdquo;). &ldquo;Schedule Matcher&rdquo; means {OPERATOR_NAME}, who
          operates the Service under that name.
        </Clause>
        <Clause n="1.2">
          This Policy is issued in accordance with the Act respecting the protection of personal
          information in the private sector (Quebec), as amended by the Act to modernize legislative
          provisions as regards the protection of personal information (&ldquo;Law 25&rdquo;), and
          the Personal Information Protection and Electronic Documents Act (Canada).
        </Clause>
        <Clause n="1.3">
          Right after creating an account with Schedule Matcher, and before being able to use it,
          you explicitly agree to this Policy and to the Terms of Service. You first choose to read
          them in French or in English. Each document is then shown to you in full, and you accept
          it by checking a box stating that you have read and accept it. That acceptance is recorded
          (clause 3.11). Holders of an account created before this step was added go through it the
          next time they open the application, before being able to continue. Where your consent is
          separately required by applicable law, it is sought separately and may be withdrawn in
          accordance with clause 10.
        </Clause>
        <Clause n="1.4">
          This Policy applies solely to the Service. It does not apply to any third-party service,
          website or application that may be accessed through the Service, each of which is governed
          by its own privacy practices.
        </Clause>
      </Section>

      <Section title="2. Person Accountable">
        <Clause n="2.1">
          Schedule Matcher is the enterprise responsible for the personal information collected
          through the Service and determines the purposes and means of its processing.
        </Clause>
        <Clause n="2.2">
          The person in charge of the protection of personal information is {OPERATOR_NAME},
          operator of Schedule Matcher. Inquiries, requests and complaints concerning personal
          information may be addressed to that person at {CONTACT_EMAIL}. Requests submitted under
          clause 10 are answered within the delays prescribed by applicable law.
        </Clause>
        <Clause n="2.3">
          <strong>Complaints.</strong> A complaint concerning personal information is examined by
          the person in charge, who answers it in writing, with reasons, within 30 days of receiving
          it. Where the answer does not satisfy you, clause 15.2 names the authorities to which you
          may turn.
        </Clause>
        <Clause n="2.4">
          <strong>Access within the enterprise.</strong> Administrative access to the information
          held is limited to the persons who need it to operate, repair and secure the Service, to
          answer your requests and to comply with the law.
        </Clause>
      </Section>

      <Section title="3. Categories of Personal Information Collected">
        <Clause n="3.1">
          <strong>Account and authentication information.</strong> Authentication is performed by a
          third-party identity provider (Google) through Supabase Auth. Upon authentication Schedule
          Matcher receives your email address, your unique account identifier with that provider,
          and the display name and profile image associated with that account. It does not receive,
          process or store the password of your Google account at any time.
        </Clause>
        <Clause n="3.2">
          <strong>Profile information.</strong> A username selected by you; a display name, taken
          from your Google account; your college, which you must choose in order to create your
          profile (at present Vanier College or Dawson College); a system-generated invite code;
          and, if you add them, a profile picture and appearance preferences applied to how your
          profile is displayed to other users.
        </Clause>
        <Clause n="3.3">
          <strong>Course schedule information.</strong> For each course record you create or accept:
          course name, course code, section, instructor name, room designation, days of the week on
          which the course meets, and start and end times.
        </Clause>
        <Clause n="3.4">
          <strong>Connection information.</strong> The identity of users to whom you have sent
          connection requests, from whom you have received them, and the status and timestamps of
          each such request.
        </Clause>
        <Clause n="3.5">
          <strong>Past uses of the schedule reader.</strong> For accounts that had a screenshot read
          before clause 4.1 applied: the date and time of each reading that went through the server.
          No image data and no course content is retained in these records, and no new ones are
          created.
        </Clause>
        <Clause n="3.6">
          <strong>Aggregate usage events.</strong> As described in clause 5.
        </Clause>
        <Clause n="3.7">
          Schedule Matcher does not collect geolocation data, contact lists, device identifiers,
          advertising identifiers, or biometric information. The Service may display sponsored
          listings, identified as such, for local businesses that pay to appear. They are selected
          according to the educational institution indicated in your profile or in those of your
          group. The Service contains no third-party advertising or tracking technology.
        </Clause>
        <Clause n="3.8">
          <strong>Term dates, availability and notifications.</strong> The term or break dates you
          enter, the busy or free times you add, with any label you give them, and the hours and
          days you prefer for meeting. The notifications sent to you and your choices about them.
          Where you turn on notifications for a device, the delivery address and encryption keys
          issued by that device&rsquo;s browser, retained until you turn them off or sign out on
          that device, or until the address stops working.
        </Clause>
        <Clause n="3.9">
          <strong>Group information.</strong> The groups (&ldquo;spaces&rdquo;) you create or join,
          your role in each, how much of your availability you show there, and the events,
          responses, tasks, polls, votes, links and descriptions you add. The files you upload to a
          group, with their name, type and size and the date they were added. Where you report a
          group: the group concerned, its owner, your account identifier and any reason you give.
        </Clause>
        <Clause n="3.10">
          <strong>Omnivox information.</strong> Only where the Service offers you this feature and
          you choose to connect. Each time you log in to Omnivox through the Service, your Omnivox
          main page and your class schedule are read. Schedule Matcher keeps the title, class and
          date of your tests and due dates; the name, code, section, time, room and teacher of your
          classes; and the community events and academic calendar of your college. Your student
          number, your Omnivox password and any 2-step code are used once, for that login, and are
          never saved. What allows Omnivox to recognise a later login is kept in encrypted form for
          no more than 30 days, on the computer that performs the login. Your grades, your messages
          and the other pages a login could reach are never opened.
        </Clause>
        <Clause n="3.11">
          <strong>Record of acceptance.</strong> When you accept this Policy or the Terms of
          Service: the document accepted, its version, the language in which it was shown to you,
          and the date and time.
        </Clause>
        <Clause n="3.12">
          <strong>Technical logs.</strong> As any hosting provider does, Supabase and Vercel record
          the network address, the type of browser and the time of requests and sign-ins, in order
          to operate and secure their services.
        </Clause>
        <Clause n="3.13">
          <strong>Error reports.</strong> Where the application fails: the error message, its
          technical details, the page concerned, your account identifier if you are signed in, and
          the date and time. They are used only to repair the Service, and are not communicated to
          any other user.
        </Clause>
        <Clause n="3.14">
          <strong>Plans outside a group.</strong> The title, date, time, place, meeting link, note
          and weekly repetition of the plans you make with friends without a group, the friends you
          invite to them, and the answer each of them gives.
        </Clause>
      </Section>

      <Section title="4. Processing of Uploaded Images">
        <Clause n="4.1">
          Where you choose a screenshot of a course schedule, its text is read on your own device.
          The image is not transmitted to Schedule Matcher or to any third party.
        </Clause>
        <Clause n="4.2">
          Before this version of the Policy, an image that your device could not read was
          transmitted to Google&rsquo;s Gemini application programming interface for text
          extraction, under terms which may allow Google to keep it, to have it examined by human
          reviewers and to use it to improve its products. Schedule Matcher no longer transmits any
          image for that purpose.
        </Clause>
        <Clause n="4.3">
          No screenshot uploaded in order to read a course schedule is written to any database or
          storage bucket of the Service. The only files the Service stores are the profile pictures
          described in clause 4.5 and the files uploaded to a group described in clause 4.6.
        </Clause>
        <Clause n="4.4">
          <strong>Automated processing.</strong> The text is read by optical character recognition.
          This processing produces a proposed transcription only. It is presented to you for review
          and correction before it is recorded, and it does not render any decision producing legal
          effects concerning you or otherwise significantly affecting you.
        </Clause>
        <Clause n="4.5">
          <strong>Profile pictures.</strong> You may choose to add a profile picture. It is cropped
          and converted on your device, which removes the location and other data recorded by the
          camera, and only the resulting picture is transmitted and stored with Supabase. It is
          displayed to every authenticated user of the Service and, as clause 7.3 describes, to any
          person who opens your invite link. It may also be opened by any person holding its web
          address, which cannot be guessed. You may replace or remove it at any time
          in the settings. The stored file is then deleted, and temporary copies held by browsers
          and delivery networks expire, ordinarily within one hour. The image associated with your
          Google account is not displayed.
        </Clause>
        <Clause n="4.6">
          <strong>Files uploaded to a group.</strong> A file you upload to a group is transmitted as
          it is, including any information recorded inside it, such as the name of its author or the
          place where a photograph was taken. It is stored with Supabase in a private storage space.
          Only the members of the group can obtain a link to it, and that link works for one hour
          for any person holding it. Schedule Matcher does not analyse the contents of files and
          does not check them for viruses.
        </Clause>
      </Section>

      <Section title="5. Aggregate Usage Events">
        <Clause n="5.1">
          The Service records a limited set of usage events for the purposes of measuring retention
          and informing product and pricing decisions. Each event consists of your account
          identifier, an event type, an optional count of the number of connections included in a
          comparison, and a timestamp.
        </Clause>
        <Clause n="5.2">
          These records expressly exclude usernames, the identity of any other user, course content,
          device information and network address information. An event records that a comparison of a
          given size occurred; it does not record the identity of the persons compared.
        </Clause>
        <Clause n="5.3">
          These records are not accessible to any user of the Service and are not communicated to any
          third party.
        </Clause>
        <Clause n="5.4">
          <strong>Sponsored listings.</strong> Where a sponsored listing is displayed on your screen,
          and where you open it, the Service records the listing concerned, your account identifier,
          the type of event and a timestamp. A display is recorded at most once per day for each
          listing. The business concerned receives monthly totals only and is not informed of your
          identity.
        </Clause>
      </Section>

      <Section title="6. Purposes of Collection and Use">
        <Clause n="6.1">Personal information is collected and used solely to:</Clause>
        <List>
          <li>establish, authenticate and maintain your account;</li>
          <li>enable you to record, correct and display your course schedule;</li>
          <li>
            enable you to establish connections with other users and to compare schedules with those
            users who have accepted a connection;
          </li>
          <li>display your profile, including any profile picture you add, to other users;</li>
          <li>
            enable you to make plans with your friends and with the members of your groups;
          </li>
          <li>
            store the files you upload to a group and make them available to its members;
          </li>
          <li>
            where you connect Omnivox, bring in and display your classes, tests and due dates;
          </li>
          <li>
            keep proof of your acceptance of this Policy and of the Terms of Service;
          </li>
          <li>enforce usage limits and protect the integrity and security of the Service;</li>
          <li>measure aggregate usage as described in clause 5;</li>
          <li>count the display and opening of sponsored listings as described in clause 5.4;</li>
          <li>respond to your inquiries and requests; and</li>
          <li>comply with applicable legal obligations.</li>
        </List>
        <Clause n="6.2">
          Personal information is not used for any purpose incompatible with those set out above
          without first obtaining your consent, save where such use is authorised or required by law.
        </Clause>
        <Clause n="6.3">
          Schedule Matcher does not sell personal information and does not communicate personal
          information to third parties for consideration or for their own commercial purposes.
        </Clause>
      </Section>

      <Section title="7. Accessibility to Other Users">
        <Clause n="7.1">
          <strong>Course schedules are restricted.</strong> Your course schedule is accessible only
          to you and to those users whose connection requests you have accepted, subject to clause
          7.5. This restriction is enforced at the database level by access control policies and not
          solely within the application interface.
        </Clause>
        <Clause n="7.2">
          <strong>Profile information is accessible to authenticated users.</strong> Your username,
          display name, profile image, educational institution and appearance preferences are
          accessible to any authenticated user of the Service, this being necessary for the search
          facility, by which users find one another by username or display name, to function. You
          should not enter information into these fields that you do not wish to be accessible to
          persons unknown to you.
        </Clause>
        <Clause n="7.3">
          <strong>Invite links.</strong> Your personal invite link and its QR code contain your
          username. Any person who opens them may see, without signing in, that username and the
          profile photo you added to the Service, if any. A user who opens
          your link while signed in and confirms is connected to you without further approval on
          your part, and clause 7.1 then applies. You may remove that connection at any time. An
          invite link to a group shows any person who opens it, without signing in, the name and
          type of the group, whether it is public or private, and its number of members. The
          description of the group appears only once that person has signed in, and its members are
          identified only once that person has joined. Any member may create and transmit such a
          link, unless the owner or an administrator of the group has turned this off.
        </Clause>
        <Clause n="7.4">
          <strong>Withdrawal of access.</strong> Removing a connection terminates that user&rsquo;s
          access to your course schedule immediately and without further action on your part.
        </Clause>
        <Clause n="7.5">
          <strong>Groups.</strong> The members of a group may see its other members, events, tasks,
          polls, links and recent activity, and may open and keep a copy of its files. By default
          they may also see the times at which you are busy, without the reason. You may change this
          for each group, so as to hide your availability entirely or to include the names of your
          courses and the labels of your busy times.
        </Clause>
        <Clause n="7.6">
          <strong>Public groups.</strong> The owner of a group may make it public. The name,
          description, type and number of members of a public group, and the time of its next event,
          are then accessible to every authenticated user, any of whom may join it without approval
          and then open its links and files. The identity of its members, the place of its events,
          its links and its files remain accessible to its members only. Where you join a public
          group, or a group to which you belong becomes public, your availability is hidden there
          until you choose to show it, and the names of your courses cannot be shown there.
        </Clause>
        <Clause n="7.7">
          <strong>Omnivox information.</strong> The tests and due dates read from Omnivox are
          accessible to you only. The classes you choose to add to your schedule become part of your
          course schedule, to which clauses 7.1 and 7.5 apply.
        </Clause>
        <Clause n="7.8">
          <strong>Plans outside a group.</strong> A plan that belongs to no group is accessible only
          to the person who organises it and to the friends that person invites, who may see its
          title, date, time, place and note, who is invited and what each of them answered. Only the
          organiser may change or delete it.
        </Clause>
      </Section>

      <Section title="8. Service Providers and Transfers Outside Quebec">
        <Clause n="8.1">
          Schedule Matcher engages the following service providers, each of which processes personal
          information on its behalf and on its instructions: Supabase (database hosting,
          authentication, and storage of profile pictures and of files uploaded to groups), Vercel
          (application hosting and delivery), and Google (identity provision). Where you turn on
          notifications, their encrypted contents are delivered through the push service of your
          browser or device maker (Apple, Google, Mozilla or Microsoft). Where a notification is sent by email, your email address and its contents
          are processed by Resend (email delivery).
        </Clause>
        <Clause n="8.2">
          These service providers may store or process personal information outside the Province of
          Quebec, including in the United States, where Supabase holds the database and the files of
          the Service. Personal information so held may be subject to the laws of the jurisdiction
          in which it is held, including lawful access by public authorities of that jurisdiction.
        </Clause>
        <Clause n="8.3">
          Prior to communicating personal information outside Quebec, Schedule Matcher conducts the
          assessment required by applicable law as to whether the information would receive adequate
          protection, having regard in particular to the sensitivity of the information, the
          purposes for which it is to be used, the protection measures that would apply to it, and
          the legal framework applicable in the receiving jurisdiction.
        </Clause>
        <Clause n="8.4">
          <strong>Supabase.</strong> Supabase stores the data of the Service and is responsible for
          the security of its own servers and infrastructure, which Schedule Matcher does not
          control. Its agreement with Schedule Matcher requires it to maintain security measures and
          to report a breach of its systems without undue delay. Schedule Matcher remains
          responsible for how access to the information is configured within the Service.
        </Clause>
      </Section>

      <Section title="9. Retention and Destruction">
        <Clause n="9.1">
          Profile information, course schedule information and connection information are retained
          until deleted by you or until the destruction of your account, whichever occurs first.
        </Clause>
        <Clause n="9.2">
          Replacing a course schedule overwrites the previous record. Prior versions are not
          retained.
        </Clause>
        <Clause n="9.3">
          Rate-limiting records cease to have operative effect after the applicable limitation
          period.
        </Clause>
        <Clause n="9.4">
          Upon destruction of your account, your profile, profile picture, course schedule,
          connection records, the files you uploaded to groups, the information read from Omnivox,
          the record of your acceptance and your authentication record are deleted, together with
          all records referencing them by way of cascading deletion, save for the records described
          in clause 5.4 and reports concerning groups, from which your account identifier is
          removed. Destruction is irreversible and deleted information cannot be restored.
        </Clause>
        <Clause n="9.5">
          <strong>Files uploaded to a group.</strong> A file is kept until you, the owner or an
          administrator of the group removes it, until the group is deleted, or until your account
          is destroyed, whichever occurs first. Leaving a group does not remove the files you
          uploaded to it: remove them before you leave.
        </Clause>
        <Clause n="9.6">
          <strong>Omnivox information.</strong> What was read from Omnivox is kept until you select
          &ldquo;Remove my Omnivox data&rdquo; or destroy your account. The encrypted information
          described in clause 3.10 is then destroyed as well, ordinarily within one hour, and in any
          event after 30 days.
        </Clause>
        <Clause n="9.7">
          The record of your acceptance is kept until the destruction of your account.
        </Clause>
        <Clause n="9.8">
          Error reports are kept until the destruction of your account at the latest.
        </Clause>
        <Clause n="9.9">
          A plan outside a group is kept until its organiser deletes it or destroys their account.
          The answers you gave to the plans of others are deleted with your account.
        </Clause>
      </Section>

      <Section title="10. Your Rights">
        <Clause n="10.1">
          Subject to the conditions and exceptions provided by applicable law, you have the right to:
        </Clause>
        <List>
          <li>
            <strong>access</strong> the personal information Schedule Matcher holds concerning you, and
            to obtain a copy of it;
          </li>
          <li>
            <strong>rectify</strong> personal information that is inaccurate, incomplete or
            equivocal;
          </li>
          <li>
            <strong>withdraw your consent</strong> to the collection, use or communication of your
            personal information, subject to the consequence that the Service may no longer be
            capable of being provided to you;
          </li>
          <li>
            <strong>obtain the destruction</strong> of your personal information where it is no
            longer necessary for the purposes for which it was collected, or where its collection,
            use or communication is not in accordance with law;
          </li>
          <li>
            <strong>receive computerised personal information</strong> you have provided in a
            structured, commonly used technological format, and to require its communication to
            another person or body so authorised by law; and
          </li>
          <li>
            <strong>be informed</strong> of the sources of the personal information Schedule
            Matcher holds concerning you and of the categories of persons having access to it within
            the enterprise.
          </li>
        </List>
        <Clause n="10.2">
          You may exercise the rights of access, rectification and destruction directly within the
          Service, or by written request to {CONTACT_EMAIL}. Schedule Matcher may require
          information reasonably necessary to verify your identity before giving effect to a
          request.
        </Clause>
        <Clause n="10.3">
          Where a request is refused in whole or in part, Schedule Matcher states the reasons for
          the refusal and informs you of your right of review.
        </Clause>
      </Section>

      <Section title="11. Security Safeguards">
        <Clause n="11.1">
          Schedule Matcher maintains security safeguards appropriate to the sensitivity of the
          personal information held, including access control policies enforced at the database
          level, encryption of personal information in transit, and restriction of administrative
          access.
        </Clause>
        <Clause n="11.2">
          No method of transmission or storage is entirely secure. While Schedule Matcher takes the
          measures described above, it does not warrant absolute security, and you should not record
          within the Service, or upload to it, any information the disclosure of which would cause
          you or another person serious prejudice.
        </Clause>
        <Clause n="11.3">
          <strong>Confidentiality incidents.</strong> In the event of a confidentiality incident
          involving personal information which presents a risk of serious injury, Schedule Matcher
          will notify the Commission d&rsquo;accès à l&rsquo;information and the persons concerned
          with diligence, and will keep a register of such incidents, in each case as required by
          applicable law.
        </Clause>
        <Clause n="11.4">
          <strong>Limits of liability.</strong> To the fullest extent permitted by applicable law,
          Schedule Matcher is not liable for a confidentiality incident that occurs at Supabase or
          at another service provider, that results from the act of a third party despite the
          safeguards described in this clause, or that results from information or files you or
          another user chose to share or from a device or account that was not kept secure. Clause
          14 of the Terms of Service sets out these limits. They do not remove any duty or right
          that applicable law does not allow to be removed.
        </Clause>
      </Section>

      <Section title="12. Technologies Stored on Your Device">
        <Clause n="12.1">
          The Service stores information in the local storage facilities of your browser or device
          for the purposes of maintaining your authenticated session, of avoiding duplicate counting
          of the usage events described in clause 5, and of restoring your last display choices,
          such as the view of your schedule, the friends you last compared with and the prompts you
          dismissed. The first two are strictly necessary to the operation of the Service. The third
          remains on your device and is not transmitted to Schedule Matcher.
        </Clause>
        <Clause n="12.2">
          While you add the Service to the home screen of a device, the Service may place one cookie
          containing a single-use code that lets the added application open already signed in to your
          account and, where you came from an invite link, the address of that invitation, so that the
          added application can open it. The cookie expires after 30 minutes, is removed when used, and
          serves no other purpose.
        </Clause>
        <Clause n="12.3">
          The Service does not employ cookies or equivalent technologies for targeted advertising,
          profiling or cross-site tracking purposes.
        </Clause>
      </Section>

      <Section title="13. Minors">
        <Clause n="13.1">
          The Service is directed to students at post-secondary educational institutions. It is not
          directed to, and may not be used by, persons under the age of 16 years.
        </Clause>
        <Clause n="13.2">
          Schedule Matcher does not knowingly collect personal information from persons under 16
          years of age. Under applicable Quebec law, consent to the collection of personal
          information concerning a minor under 14 years of age must in any case be given by the
          person having parental authority.
        </Clause>
        <Clause n="13.3">
          Where Schedule Matcher becomes aware that personal information concerning a person under
          16 years of age has been collected, it will destroy it without delay. Any person having
          parental authority may report such a case at {CONTACT_EMAIL}.
        </Clause>
      </Section>

      <Section title="14. Amendment of this Policy">
        <Clause n="14.1">
          Schedule Matcher may amend this Policy from time to time. The date of the most recent
          amendment appears at the head of this document.
        </Clause>
        <Clause n="14.2">
          Where an amendment materially affects the manner in which your personal information is
          collected, used or communicated, Schedule Matcher will give notice within the Service
          before the amendment takes effect and, where required by law, will obtain your consent.
        </Clause>
      </Section>

      <Section title="15. Governing Law and Recourse">
        <Clause n="15.1">
          This Policy is governed by and construed in accordance with the laws of {JURISDICTION}.
        </Clause>
        <Clause n="15.2">
          Nothing in this Policy limits any right or recourse available to you under applicable law,
          including your right to submit a complaint to the Commission d&rsquo;acc&egrave;s &agrave;
          l&rsquo;information du Qu&eacute;bec or to the Office of the Privacy Commissioner of Canada.
        </Clause>
        <Clause n="15.3">
          All communications concerning this Policy shall be addressed to {OPERATOR_NAME}, operator
          of Schedule Matcher, at {CONTACT_EMAIL}.
        </Clause>
      </Section>

      <Section title="16. Language">
        <Clause n="16.1">
          This Policy is available in English and in French. In the event of any inconsistency or
          conflict between the two versions, the French version prevails, in accordance with the
          Charter of the French Language.
        </Clause>
        <Clause n="16.2">
          You choose the French or the English version before the first document is shown to you.
          You may switch between them at any time using the language control at the top of this
          page.
        </Clause>
      </Section>
    </>
  );
}

export function PrivacyFr() {
  return (
    <>
      <Section title="1. Introduction et portée">
        <Clause n="1.1">
          La présente politique de confidentialité (la « Politique ») régit la collecte,
          l&rsquo;utilisation, la communication, la conservation et la destruction des
          renseignements personnels par Schedule Matcher dans le cadre de l&rsquo;application
          Schedule Matcher et de tout site Web ou service qui y est associé (collectivement, le «
          Service »). « Schedule Matcher » désigne {OPERATOR_NAME}, qui exploite le Service sous ce
          nom.
        </Clause>
        <Clause n="1.2">
          La présente Politique est établie conformément à la Loi sur la protection des
          renseignements personnels dans le secteur privé (Québec), telle que modifiée par la Loi
          modernisant des dispositions législatives en matière de protection des renseignements
          personnels (la « Loi 25 »), ainsi qu&rsquo;à la Loi sur la protection des renseignements
          personnels et les documents électroniques (Canada).
        </Clause>
        <Clause n="1.3">
          Immédiatement après avoir créé un compte auprès de Schedule Matcher, et avant de pouvoir
          l&rsquo;utiliser, vous acceptez explicitement la présente Politique et les Conditions
          d&rsquo;utilisation. Vous choisissez d&rsquo;abord de les lire en français ou en anglais.
          Chaque document vous est ensuite présenté en entier, et vous l&rsquo;acceptez en cochant
          une case indiquant que vous l&rsquo;avez lu et que vous l&rsquo;acceptez. Cette
          acceptation est consignée (clause 3.11). Les titulaires d&rsquo;un compte créé avant
          l&rsquo;ajout de cette étape la franchissent la prochaine fois qu&rsquo;ils ouvrent
          l&rsquo;application, avant de pouvoir continuer. Lorsque votre consentement est exigé
          séparément par la loi applicable, il est sollicité séparément et peut être retiré
          conformément à la clause 10.
        </Clause>
        <Clause n="1.4">
          La présente Politique s&rsquo;applique uniquement au Service. Elle ne s&rsquo;applique à
          aucun service, site Web ou application de tiers auquel il est possible d&rsquo;accéder par
          l&rsquo;entremise du Service, chacun étant régi par ses propres pratiques de
          confidentialité.
        </Clause>
      </Section>

      <Section title="2. Personne responsable">
        <Clause n="2.1">
          Schedule Matcher est l&rsquo;entreprise responsable des renseignements personnels
          recueillis par l&rsquo;entremise du Service et détermine les fins et les moyens de leur
          traitement.
        </Clause>
        <Clause n="2.2">
          La personne responsable de la protection des renseignements personnels est{' '}
          {OPERATOR_NAME}, qui exploite Schedule Matcher. Les demandes de renseignements, demandes
          et plaintes concernant les renseignements personnels peuvent lui être adressées à{' '}
          {CONTACT_EMAIL}. Les demandes présentées en vertu de la clause 10 font l&rsquo;objet
          d&rsquo;une réponse dans les délais prescrits par la loi applicable.
        </Clause>
        <Clause n="2.3">
          <strong>Plaintes.</strong> Une plainte concernant des renseignements personnels est
          examinée par la personne responsable, qui y répond par écrit, avec motifs, dans les 30
          jours suivant sa réception. Si la réponse ne vous satisfait pas, la clause 15.2 indique
          les autorités auxquelles vous pouvez vous adresser.
        </Clause>
        <Clause n="2.4">
          <strong>Accès au sein de l&rsquo;entreprise.</strong> L&rsquo;accès administratif aux
          renseignements détenus est limité aux personnes qui en ont besoin pour exploiter, réparer
          et sécuriser le Service, pour répondre à vos demandes et pour se conformer à la loi.
        </Clause>
      </Section>

      <Section title="3. Catégories de renseignements personnels recueillis">
        <Clause n="3.1">
          <strong>Renseignements de compte et d&rsquo;authentification.</strong>{' '}
          L&rsquo;authentification est effectuée par un fournisseur d&rsquo;identité tiers (Google)
          par l&rsquo;entremise de Supabase Auth. Lors de l&rsquo;authentification, Schedule Matcher
          reçoit votre adresse courriel, votre identifiant de compte unique auprès de ce
          fournisseur, ainsi que le nom d&rsquo;affichage et l&rsquo;image de profil associés à ce
          compte. Schedule Matcher ne reçoit, ne traite ni ne conserve le mot de passe de votre
          compte Google, à aucun moment.
        </Clause>
        <Clause n="3.2">
          <strong>Renseignements de profil.</strong> Un nom d&rsquo;utilisateur que vous choisissez;
          un nom d&rsquo;affichage, tiré de votre compte Google; votre collège, que vous devez
          choisir pour créer votre profil (actuellement le Collège Vanier ou le Collège Dawson); un
          code d&rsquo;invitation généré par le système; et, si vous les ajoutez, une photo de
          profil et des préférences d&rsquo;apparence appliquées à la façon dont votre profil est
          affiché aux autres utilisateurs.
        </Clause>
        <Clause n="3.3">
          <strong>Renseignements relatifs à l&rsquo;horaire de cours.</strong> Pour chaque cours que
          vous créez ou acceptez : le nom du cours, le code de cours, la section, le nom du chargé de
          cours, la désignation du local, les jours de la semaine où le cours a lieu, ainsi que les
          heures de début et de fin.
        </Clause>
        <Clause n="3.4">
          <strong>Renseignements relatifs aux Contacts.</strong> L&rsquo;identité des utilisateurs à
          qui vous avez envoyé des demandes de mise en relation, de qui vous en avez reçu, ainsi que
          le statut et l&rsquo;horodatage de chacune de ces demandes.
        </Clause>
        <Clause n="3.5">
          <strong>Utilisations passées du lecteur d&rsquo;horaire.</strong> Pour les comptes dont
          une capture d&rsquo;écran a été lue avant l&rsquo;application de la clause 4.1 : la date
          et l&rsquo;heure de chaque lecture passée par le serveur. Aucune donnée d&rsquo;image ni
          aucun contenu de cours n&rsquo;est conservé dans ces registres, et aucun nouveau
          n&rsquo;est créé.
        </Clause>
        <Clause n="3.6">
          <strong>Événements d&rsquo;utilisation agrégés.</strong> Tel que décrit à la clause 5.
        </Clause>
        <Clause n="3.7">
          Schedule Matcher ne recueille pas de données de géolocalisation, de listes de contacts,
          d&rsquo;identifiants d&rsquo;appareil, d&rsquo;identifiants publicitaires, ni de
          renseignements biométriques. Le Service peut afficher des annonces commanditées,
          identifiées comme telles, d&rsquo;entreprises locales qui paient pour y figurer. Elles
          sont choisies selon l&rsquo;établissement d&rsquo;enseignement indiqué dans votre profil
          ou dans ceux de votre groupe. Le Service ne contient aucune technologie publicitaire ou de
          suivi de tiers.
        </Clause>
        <Clause n="3.8">
          <strong>Dates de session, disponibilités et notifications.</strong> Les dates de session
          ou de congé que vous saisissez, les moments occupés ou libres que vous ajoutez, avec le
          libellé que vous leur donnez, le cas échéant, ainsi que les heures et les jours que vous
          préférez pour vous réunir. Les notifications qui vous sont envoyées et vos choix à leur
          égard. Lorsque vous activez les notifications sur un appareil, l&rsquo;adresse
          d&rsquo;envoi et les clés de chiffrement émises par le navigateur de cet appareil,
          conservées jusqu&rsquo;à ce que vous les désactiviez, que vous vous déconnectiez sur cet
          appareil ou que l&rsquo;adresse cesse de fonctionner.
        </Clause>
        <Clause n="3.9">
          <strong>Renseignements relatifs aux groupes.</strong> Les groupes (« spaces ») que vous
          créez ou auxquels vous vous joignez, votre rôle dans chacun, la part de vos disponibilités
          que vous y affichez, ainsi que les événements, réponses, tâches, sondages, votes, liens et
          descriptions que vous y ajoutez. Les fichiers que vous téléversez dans un groupe, avec
          leur nom, leur type, leur taille et la date de leur ajout. Lorsque vous signalez un groupe
          : le groupe visé, son propriétaire, votre identifiant de compte et le motif que vous
          indiquez, le cas échéant.
        </Clause>
        <Clause n="3.10">
          <strong>Renseignements provenant d&rsquo;Omnivox.</strong> Seulement lorsque le Service
          vous offre cette fonctionnalité et que vous choisissez de vous connecter. Chaque fois que
          vous ouvrez une session Omnivox par l&rsquo;entremise du Service, votre page
          d&rsquo;accueil Omnivox et votre horaire de cours sont lus. Schedule Matcher conserve le
          titre, le cours et la date de vos examens et de vos échéances; le nom, le code, la
          section, l&rsquo;heure, le local et l&rsquo;enseignant de vos cours; ainsi que les
          événements de la communauté et le calendrier scolaire de votre collège. Votre numéro
          d&rsquo;étudiant, votre mot de passe Omnivox et tout code de vérification en deux étapes
          sont utilisés une seule fois, pour cette connexion, et ne sont jamais enregistrés. Ce qui
          permet à Omnivox de reconnaître une connexion ultérieure est conservé sous forme chiffrée
          pendant au plus 30 jours, sur l&rsquo;ordinateur qui effectue la connexion. Vos notes, vos
          messages et les autres pages auxquelles une connexion pourrait donner accès ne sont jamais
          ouverts.
        </Clause>
        <Clause n="3.11">
          <strong>Registre d&rsquo;acceptation.</strong> Lorsque vous acceptez la présente Politique
          ou les Conditions d&rsquo;utilisation : le document accepté, sa version, la langue dans
          laquelle il vous a été présenté, ainsi que la date et l&rsquo;heure.
        </Clause>
        <Clause n="3.12">
          <strong>Journaux techniques.</strong> Comme tout hébergeur, Supabase et Vercel consignent
          l&rsquo;adresse réseau, le type de navigateur et l&rsquo;heure des requêtes et des
          connexions, afin d&rsquo;exploiter et de sécuriser leurs services.
        </Clause>
        <Clause n="3.13">
          <strong>Rapports d&rsquo;erreur.</strong> Lorsque l&rsquo;application éprouve une
          défaillance : le message d&rsquo;erreur, ses détails techniques, la page visée, votre
          identifiant de compte si vous êtes connecté, ainsi que la date et l&rsquo;heure. Ils
          servent uniquement à réparer le Service et ne sont communiqués à aucun autre utilisateur.
        </Clause>
        <Clause n="3.14">
          <strong>Plans hors groupe.</strong> Le titre, la date, l&rsquo;heure, le lieu, le lien de
          réunion, la note et la répétition hebdomadaire des plans que vous faites avec des amis
          sans passer par un groupe, les amis que vous y invitez, ainsi que la réponse de chacun.
        </Clause>
      </Section>

      <Section title="4. Traitement des images téléversées">
        <Clause n="4.1">
          Lorsque vous choisissez une capture d&rsquo;écran d&rsquo;un horaire de cours, son texte
          est lu sur votre propre appareil. L&rsquo;image n&rsquo;est transmise ni à Schedule
          Matcher ni à aucun tiers.
        </Clause>
        <Clause n="4.2">
          Avant la présente version de la Politique, une image que votre appareil ne parvenait pas à
          lire était transmise à l&rsquo;interface de programmation Gemini de Google pour en
          extraire le texte, selon des conditions qui peuvent permettre à Google de la conserver, de
          la faire examiner par des personnes et de l&rsquo;utiliser pour améliorer ses produits.
          Schedule Matcher ne transmet plus aucune image à cette fin.
        </Clause>
        <Clause n="4.3">
          Aucune capture d&rsquo;écran téléversée en vue de lire un horaire de cours n&rsquo;est
          enregistrée dans une base de données ou un espace de stockage du Service. Les seuls
          fichiers que le Service conserve sont les photos de profil décrites à la clause 4.5 et les
          fichiers téléversés dans un groupe décrits à la clause 4.6.
        </Clause>
        <Clause n="4.4">
          <strong>Traitement automatisé.</strong> Le texte est lu par reconnaissance optique de
          caractères. Ce traitement ne produit qu&rsquo;une proposition de transcription. Elle vous
          est présentée aux fins de révision et de correction avant d&rsquo;être enregistrée, et ne
          donne lieu à aucune décision produisant des effets juridiques à votre égard ou vous
          affectant de façon importante.
        </Clause>
        <Clause n="4.5">
          <strong>Photos de profil.</strong> Vous pouvez choisir d&rsquo;ajouter une photo de
          profil. Elle est recadrée et convertie sur votre appareil, ce qui en retire la
          localisation et les autres données inscrites par l&rsquo;appareil photo, et seule
          l&rsquo;image qui en résulte est transmise et conservée auprès de Supabase. Elle est
          affichée à tout utilisateur authentifié du Service et, comme le décrit la clause 7.3, à
          toute personne qui ouvre votre lien d&rsquo;invitation. Elle peut aussi être ouverte par
          toute personne détenant son adresse Web, laquelle ne peut être devinée. Vous pouvez la remplacer ou la
          retirer en tout temps dans les paramètres. Le fichier conservé est alors supprimé, et les
          copies temporaires détenues par les navigateurs et les réseaux de diffusion expirent,
          normalement dans un délai d&rsquo;une heure. L&rsquo;image associée à votre compte Google
          n&rsquo;est pas affichée.
        </Clause>
        <Clause n="4.6">
          <strong>Fichiers téléversés dans un groupe.</strong> Un fichier que vous téléversez dans
          un groupe est transmis tel quel, y compris tout renseignement inscrit à l&rsquo;intérieur,
          comme le nom de son auteur ou le lieu où une photo a été prise. Il est conservé auprès de
          Supabase dans un espace de stockage privé. Seuls les membres du groupe peuvent en obtenir
          un lien, et ce lien fonctionne pendant une heure pour toute personne qui le détient.
          Schedule Matcher n&rsquo;analyse pas le contenu des fichiers et ne vérifie pas s&rsquo;ils
          contiennent des virus.
        </Clause>
      </Section>

      <Section title="5. Événements d'utilisation agrégés">
        <Clause n="5.1">
          Le Service enregistre un ensemble limité d&rsquo;événements d&rsquo;utilisation aux fins de
          mesurer la rétention et d&rsquo;éclairer les décisions relatives au produit et à la
          tarification. Chaque événement comprend votre identifiant de compte, un type
          d&rsquo;événement, un nombre facultatif de contacts inclus dans une comparaison, et un
          horodatage.
        </Clause>
        <Clause n="5.2">
          Ces registres excluent expressément les noms d&rsquo;utilisateur, l&rsquo;identité de tout
          autre utilisateur, le contenu des cours, les renseignements sur l&rsquo;appareil et les
          renseignements relatifs à l&rsquo;adresse réseau. Un événement enregistre qu&rsquo;une
          comparaison d&rsquo;une taille donnée a eu lieu; il n&rsquo;enregistre pas l&rsquo;identité
          des personnes comparées.
        </Clause>
        <Clause n="5.3">
          Ces registres ne sont accessibles à aucun utilisateur du Service et ne sont communiqués à
          aucun tiers.
        </Clause>
        <Clause n="5.4">
          <strong>Annonces commanditées.</strong> Lorsqu&rsquo;une annonce commanditée s&rsquo;affiche
          à votre écran et lorsque vous l&rsquo;ouvrez, le Service enregistre l&rsquo;annonce visée,
          votre identifiant de compte, le type d&rsquo;événement et un horodatage. Un affichage est
          enregistré au plus une fois par jour pour chaque annonce. L&rsquo;entreprise visée ne reçoit
          que des totaux mensuels et n&rsquo;est pas informée de votre identité.
        </Clause>
      </Section>

      <Section title="6. Fins de la collecte et de l'utilisation">
        <Clause n="6.1">Les renseignements personnels sont recueillis et utilisés uniquement aux fins suivantes :</Clause>
        <List>
          <li>établir, authentifier et maintenir votre compte;</li>
          <li>vous permettre d&rsquo;enregistrer, de corriger et d&rsquo;afficher votre horaire de cours;</li>
          <li>
            vous permettre d&rsquo;établir des contacts avec d&rsquo;autres utilisateurs et de
            comparer les horaires avec les utilisateurs ayant accepté une mise en relation;
          </li>
          <li>afficher votre profil, y compris toute photo de profil que vous ajoutez, aux autres utilisateurs;</li>
          <li>
            vous permettre de faire des plans avec vos amis et avec les membres de vos groupes;
          </li>
          <li>
            conserver les fichiers que vous téléversez dans un groupe et les mettre à la disposition
            de ses membres;
          </li>
          <li>
            lorsque vous connectez Omnivox, importer et afficher vos cours, vos examens et vos
            échéances;
          </li>
          <li>
            conserver la preuve de votre acceptation de la présente Politique et des Conditions
            d&rsquo;utilisation;
          </li>
          <li>faire respecter les limites d&rsquo;utilisation et protéger l&rsquo;intégrité et la sécurité du Service;</li>
          <li>mesurer l&rsquo;utilisation agrégée, tel que décrit à la clause 5;</li>
          <li>compter l&rsquo;affichage et l&rsquo;ouverture des annonces commanditées, tel que décrit à la clause 5.4;</li>
          <li>répondre à vos demandes de renseignements et à vos demandes; et</li>
          <li>respecter les obligations légales applicables.</li>
        </List>
        <Clause n="6.2">
          Les renseignements personnels ne sont pas utilisés à une fin incompatible avec celles
          énoncées ci-dessus sans que votre consentement ne soit préalablement obtenu, sauf lorsque
          une telle utilisation est autorisée ou exigée par la loi.
        </Clause>
        <Clause n="6.3">
          Schedule Matcher ne vend pas de renseignements personnels et n&rsquo;en communique pas à
          des tiers moyennant contrepartie ou à leurs propres fins commerciales.
        </Clause>
      </Section>

      <Section title="7. Accessibilité aux autres utilisateurs">
        <Clause n="7.1">
          <strong>Les horaires de cours sont restreints.</strong> Votre horaire de cours
          n&rsquo;est accessible qu&rsquo;à vous-même et aux utilisateurs dont vous avez accepté les
          demandes de mise en relation, sous réserve de la clause 7.5. Cette restriction est
          appliquée au niveau de la base de données au moyen de politiques de contrôle
          d&rsquo;accès, et non uniquement dans l&rsquo;interface de l&rsquo;application.
        </Clause>
        <Clause n="7.2">
          <strong>Les renseignements de profil sont accessibles aux utilisateurs authentifiés.</strong>{' '}
          Votre nom d&rsquo;utilisateur, votre nom d&rsquo;affichage, votre image de profil, votre
          établissement d&rsquo;enseignement et vos préférences d&rsquo;apparence sont accessibles à
          tout utilisateur authentifié du Service, cela étant nécessaire au fonctionnement de
          l&rsquo;outil de recherche, qui permet aux utilisateurs de se trouver par nom
          d&rsquo;utilisateur ou par nom d&rsquo;affichage. Vous ne devriez inscrire dans ces
          champs aucun renseignement que vous ne souhaitez pas voir accessible à des personnes qui
          vous sont inconnues.
        </Clause>
        <Clause n="7.3">
          <strong>Liens d&rsquo;invitation.</strong> Votre lien d&rsquo;invitation personnel et son
          code QR contiennent votre nom d&rsquo;utilisateur. Toute personne qui les ouvre peut voir,
          sans se connecter, ce nom d&rsquo;utilisateur et la photo de profil que vous avez ajoutée
          au Service, le cas échéant. L&rsquo;utilisateur connecté qui ouvre votre lien et confirme est
          mis en relation avec vous sans autre approbation de votre part, et la clause 7.1
          s&rsquo;applique alors. Vous pouvez supprimer ce contact en tout temps. Un lien
          d&rsquo;invitation à un groupe montre à toute personne qui l&rsquo;ouvre, sans
          qu&rsquo;elle se connecte, le nom et le type du groupe, son caractère public ou privé et
          le nombre de ses membres. La description du groupe n&rsquo;est affichée qu&rsquo;une fois
          cette personne connectée, et l&rsquo;identité de ses membres, qu&rsquo;une fois
          qu&rsquo;elle s&rsquo;y est jointe. Tout membre peut créer et transmettre un tel lien, sauf
          si le propriétaire ou un administrateur du groupe a désactivé cette possibilité.
        </Clause>
        <Clause n="7.4">
          <strong>Retrait de l&rsquo;accès.</strong> La suppression d&rsquo;un contact met fin
          immédiatement à l&rsquo;accès de cet utilisateur à votre horaire de cours, sans autre
          intervention de votre part.
        </Clause>
        <Clause n="7.5">
          <strong>Groupes.</strong> Les membres d&rsquo;un groupe peuvent voir ses autres membres,
          ses événements, ses tâches, ses sondages, ses liens et son activité récente, et peuvent
          ouvrir ses fichiers et en garder une copie. Par défaut, ils peuvent aussi voir les moments
          où vous êtes occupé, sans le motif. Vous pouvez modifier ce réglage pour chaque groupe,
          afin de masquer entièrement vos disponibilités ou d&rsquo;y inclure le nom de vos cours et
          le libellé de vos moments occupés.
        </Clause>
        <Clause n="7.6">
          <strong>Groupes publics.</strong> Le propriétaire d&rsquo;un groupe peut le rendre public.
          Le nom, la description, le type et le nombre de membres d&rsquo;un groupe public, ainsi
          que l&rsquo;heure de son prochain événement, sont alors accessibles à tout utilisateur
          authentifié, et chacun peut s&rsquo;y joindre sans approbation, puis en ouvrir les liens
          et les fichiers. L&rsquo;identité de ses membres, le lieu de ses événements, ses liens et
          ses fichiers ne demeurent accessibles qu&rsquo;à ses membres. Lorsque vous vous joignez à
          un groupe public, ou lorsqu&rsquo;un groupe dont vous faites partie devient public, vos
          disponibilités y sont masquées jusqu&rsquo;à ce que vous choisissiez de les afficher, et
          le nom de vos cours ne peut pas y être affiché.
        </Clause>
        <Clause n="7.7">
          <strong>Renseignements provenant d&rsquo;Omnivox.</strong> Les examens et les échéances
          lus dans Omnivox ne sont accessibles qu&rsquo;à vous. Les cours que vous choisissez
          d&rsquo;ajouter à votre horaire font partie de votre horaire de cours, auquel
          s&rsquo;appliquent les clauses 7.1 et 7.5.
        </Clause>
        <Clause n="7.8">
          <strong>Plans hors groupe.</strong> Un plan qui n&rsquo;appartient à aucun groupe
          n&rsquo;est accessible qu&rsquo;à la personne qui l&rsquo;organise et aux amis
          qu&rsquo;elle invite, lesquels peuvent voir son titre, sa date, son heure, son lieu et sa
          note, les personnes invitées et la réponse de chacune. Seule la personne qui
          l&rsquo;organise peut le modifier ou le supprimer.
        </Clause>
      </Section>

      <Section title="8. Prestataires de services et transferts hors Québec">
        <Clause n="8.1">
          Schedule Matcher fait appel aux prestataires de services suivants, chacun traitant des
          renseignements personnels pour son compte et selon ses instructions : Supabase
          (hébergement de la base de données, authentification, et conservation des photos de profil
          et des fichiers téléversés dans les groupes), Vercel (hébergement et diffusion de
          l&rsquo;application), et Google (fourniture d&rsquo;identité). Lorsque vous activez
          les notifications, leur contenu chiffré est acheminé par le service de notifications du fabricant de votre
          navigateur ou de votre appareil (Apple, Google, Mozilla ou Microsoft). Lorsqu&rsquo;une
          notification est envoyée par courriel, votre adresse courriel et son contenu sont traités
          par Resend (envoi de courriels).
        </Clause>
        <Clause n="8.2">
          Ces prestataires de services peuvent conserver ou traiter des renseignements personnels à
          l&rsquo;extérieur de la province de Québec, y compris aux États-Unis, où Supabase détient
          la base de données et les fichiers du Service. Les renseignements personnels ainsi
          conservés peuvent être assujettis aux lois du ressort où ils sont conservés, y compris à
          l&rsquo;accès licite par les autorités publiques de ce ressort.
        </Clause>
        <Clause n="8.3">
          Avant de communiquer des renseignements personnels à l&rsquo;extérieur du Québec, Schedule
          Matcher procède à l&rsquo;évaluation exigée par la loi applicable quant à savoir si les
          renseignements bénéficieraient d&rsquo;une protection adéquate, en tenant compte notamment
          de la sensibilité des renseignements, des fins pour lesquelles ils seront utilisés, des
          mesures de protection dont ils bénéficieraient, et du cadre juridique applicable dans le
          ressort destinataire.
        </Clause>
        <Clause n="8.4">
          <strong>Supabase.</strong> Supabase conserve les données du Service et est responsable de
          la sécurité de ses propres serveurs et de son infrastructure, sur lesquels Schedule
          Matcher n&rsquo;a aucun contrôle. Son entente avec Schedule Matcher l&rsquo;oblige à
          maintenir des mesures de sécurité et à signaler sans retard indu une atteinte à ses
          systèmes. Schedule Matcher demeure responsable de la façon dont l&rsquo;accès aux
          renseignements est configuré dans le Service.
        </Clause>
      </Section>

      <Section title="9. Conservation et destruction">
        <Clause n="9.1">
          Les renseignements de profil, les renseignements relatifs à l&rsquo;horaire de cours et les
          renseignements relatifs aux Contacts sont conservés jusqu&rsquo;à ce que vous les supprimiez
          ou jusqu&rsquo;à la destruction de votre compte, selon la première éventualité.
        </Clause>
        <Clause n="9.2">
          Le remplacement d&rsquo;un horaire de cours écrase l&rsquo;enregistrement précédent. Les
          versions antérieures ne sont pas conservées.
        </Clause>
        <Clause n="9.3">
          Les registres de limitation d&rsquo;utilisation cessent d&rsquo;avoir effet à
          l&rsquo;expiration de la période de limitation applicable.
        </Clause>
        <Clause n="9.4">
          Dès la destruction de votre compte, votre profil, votre photo de profil, votre horaire de
          cours, vos registres de Contacts, les fichiers que vous avez téléversés dans des groupes,
          les renseignements lus dans Omnivox, le registre de votre acceptation et votre registre
          d&rsquo;authentification sont supprimés, de même que tous les registres qui y font
          référence, par suppression en cascade, à l&rsquo;exception des registres décrits à la
          clause 5.4 et des signalements visant des groupes, desquels votre identifiant de compte
          est retiré. La destruction est irréversible et les renseignements supprimés ne peuvent
          être restaurés.
        </Clause>
        <Clause n="9.5">
          <strong>Fichiers téléversés dans un groupe.</strong> Un fichier est conservé jusqu&rsquo;à
          ce que vous, le propriétaire ou un administrateur du groupe le retiriez, jusqu&rsquo;à ce
          que le groupe soit supprimé ou jusqu&rsquo;à la destruction de votre compte, selon la
          première éventualité. Quitter un groupe ne retire pas les fichiers que vous y avez
          téléversés : retirez-les avant de partir.
        </Clause>
        <Clause n="9.6">
          <strong>Renseignements provenant d&rsquo;Omnivox.</strong> Ce qui a été lu dans Omnivox
          est conservé jusqu&rsquo;à ce que vous sélectionniez « Remove my Omnivox data » ou que
          vous détruisiez votre compte. Les renseignements chiffrés décrits à la clause 3.10 sont
          alors détruits eux aussi, normalement dans un délai d&rsquo;une heure, et dans tous les
          cas après 30 jours.
        </Clause>
        <Clause n="9.7">
          Le registre de votre acceptation est conservé jusqu&rsquo;à la destruction de votre
          compte.
        </Clause>
        <Clause n="9.8">
          Les rapports d&rsquo;erreur sont conservés au plus tard jusqu&rsquo;à la destruction de
          votre compte.
        </Clause>
        <Clause n="9.9">
          Un plan hors groupe est conservé jusqu&rsquo;à ce que la personne qui l&rsquo;organise le
          supprime ou détruise son compte. Les réponses que vous avez données aux plans des autres
          sont supprimées avec votre compte.
        </Clause>
      </Section>

      <Section title="10. Vos droits">
        <Clause n="10.1">
          Sous réserve des conditions et exceptions prévues par la loi applicable, vous avez le
          droit :
        </Clause>
        <List>
          <li>
            <strong>d&rsquo;accéder</strong> aux renseignements personnels que Schedule Matcher
            détient à votre sujet et d&rsquo;en obtenir une copie;
          </li>
          <li>
            <strong>de faire rectifier</strong> les renseignements personnels qui sont inexacts,
            incomplets ou équivoques;
          </li>
          <li>
            <strong>de retirer votre consentement</strong> à la collecte, à l&rsquo;utilisation ou à
            la communication de vos renseignements personnels, sous réserve que le Service puisse
            alors ne plus pouvoir vous être fourni;
          </li>
          <li>
            <strong>d&rsquo;obtenir la destruction</strong> de vos renseignements personnels lorsque
            ceux-ci ne sont plus nécessaires aux fins pour lesquelles ils ont été recueillis, ou
            lorsque leur collecte, leur utilisation ou leur communication n&rsquo;est pas conforme à
            la loi;
          </li>
          <li>
            <strong>de recevoir les renseignements personnels informatisés</strong> que vous avez
            fournis dans un format technologique structuré et couramment utilisé, et
            d&rsquo;exiger leur communication à une autre personne ou à un autre organisme ainsi
            autorisé par la loi; et
          </li>
          <li>
            <strong>d&rsquo;être informé</strong> des sources des renseignements personnels que
            Schedule Matcher détient à votre sujet et des catégories de personnes y ayant accès au
            sein de l&rsquo;entreprise.
          </li>
        </List>
        <Clause n="10.2">
          Vous pouvez exercer les droits d&rsquo;accès, de rectification et de destruction
          directement à même le Service, ou par demande écrite à {CONTACT_EMAIL}. Schedule Matcher
          peut exiger les renseignements raisonnablement nécessaires pour vérifier votre identité
          avant de donner suite à une demande.
        </Clause>
        <Clause n="10.3">
          Lorsqu&rsquo;une demande est refusée en tout ou en partie, Schedule Matcher en indique les
          motifs et vous informe de votre droit de révision.
        </Clause>
      </Section>

      <Section title="11. Mesures de sécurité">
        <Clause n="11.1">
          Schedule Matcher maintient des mesures de sécurité proportionnées à la sensibilité des
          renseignements personnels détenus, y compris des politiques de contrôle d&rsquo;accès
          appliquées au niveau de la base de données, le chiffrement des renseignements personnels
          en transit, et la restriction de l&rsquo;accès administratif.
        </Clause>
        <Clause n="11.2">
          Aucune méthode de transmission ou de conservation n&rsquo;est entièrement sécuritaire.
          Bien que Schedule Matcher prenne les mesures décrites ci-dessus, il ne garantit pas une
          sécurité absolue, et vous ne devriez inscrire dans le Service, ni y téléverser, aucun
          renseignement dont la divulgation causerait un préjudice sérieux à vous-même ou à une
          autre personne.
        </Clause>
        <Clause n="11.3">
          <strong>Incidents de confidentialité.</strong> En cas d&rsquo;incident de confidentialité
          touchant des renseignements personnels qui présente un risque de préjudice sérieux,
          Schedule Matcher en avisera avec diligence la Commission d&rsquo;accès à
          l&rsquo;information ainsi que les personnes concernées, et tiendra un registre de ces
          incidents, le tout tel qu&rsquo;exigé par la loi applicable.
        </Clause>
        <Clause n="11.4">
          <strong>Limites de responsabilité.</strong> Dans toute la mesure permise par la loi
          applicable, Schedule Matcher n&rsquo;est pas responsable d&rsquo;un incident de
          confidentialité qui survient chez Supabase ou chez un autre prestataire de services, qui
          résulte du fait d&rsquo;un tiers malgré les mesures décrites à la présente clause, ou qui
          résulte de renseignements ou de fichiers que vous ou un autre utilisateur avez choisi de
          partager ou d&rsquo;un appareil ou d&rsquo;un compte qui n&rsquo;a pas été gardé en
          sécurité. La clause 14 des Conditions d&rsquo;utilisation énonce ces limites. Elles ne
          retirent aucune obligation ni aucun droit que la loi applicable ne permet pas de retirer.
        </Clause>
      </Section>

      <Section title="12. Technologies conservées sur votre appareil">
        <Clause n="12.1">
          Le Service conserve des renseignements dans les espaces de stockage local de votre
          navigateur ou de votre appareil, aux fins de maintenir votre session authentifiée,
          d&rsquo;éviter le comptage en double des événements d&rsquo;utilisation décrits à la
          clause 5 et de rétablir vos derniers choix d&rsquo;affichage, comme la vue de votre
          horaire, les amis avec lesquels vous vous êtes comparé en dernier et les messages que vous
          avez fermés. Les deux premières fins sont strictement nécessaires au fonctionnement du
          Service. Les renseignements visés par la troisième demeurent sur votre appareil et ne sont
          pas transmis à Schedule Matcher.
        </Clause>
        <Clause n="12.2">
          Lorsque vous ajoutez le Service à l&rsquo;écran d&rsquo;accueil d&rsquo;un appareil, le
          Service peut y placer un témoin contenant un code à usage unique qui permet à
          l&rsquo;application ajoutée de s&rsquo;ouvrir en étant déjà connectée à votre compte et, si
          vous êtes arrivé par un lien d&rsquo;invitation, l&rsquo;adresse de cette invitation, afin
          que l&rsquo;application ajoutée puisse l&rsquo;ouvrir. Le témoin expire après 30 minutes, est
          retiré dès qu&rsquo;il est utilisé et ne sert à aucune autre fin.
        </Clause>
        <Clause n="12.3">
          Le Service n&rsquo;utilise aucun témoin ni technologie équivalente à des fins de publicité
          ciblée, de profilage ou de suivi intersite.
        </Clause>
      </Section>

      <Section title="13. Mineurs">
        <Clause n="13.1">
          Le Service s&rsquo;adresse aux étudiants d&rsquo;établissements d&rsquo;enseignement
          postsecondaire. Il ne s&rsquo;adresse pas aux personnes âgées de moins de 16 ans et ne
          peut être utilisé par elles.
        </Clause>
        <Clause n="13.2">
          Schedule Matcher ne recueille pas sciemment de renseignements personnels auprès de
          personnes âgées de moins de 16 ans. En vertu de la loi québécoise applicable, le
          consentement à la collecte de renseignements personnels concernant un mineur de moins de
          14 ans doit dans tous les cas être donné par le titulaire de l&rsquo;autorité parentale.
        </Clause>
        <Clause n="13.3">
          Lorsque Schedule Matcher prend connaissance que des renseignements personnels concernant
          une personne de moins de 16 ans ont été recueillis, il les détruit sans délai. Toute
          personne titulaire de l&rsquo;autorité parentale peut signaler un tel cas à{' '}
          {CONTACT_EMAIL}.
        </Clause>
      </Section>

      <Section title="14. Modification de la présente Politique">
        <Clause n="14.1">
          Schedule Matcher peut modifier la présente Politique de temps à autre. La date de la plus
          récente modification figure au haut du présent document.
        </Clause>
        <Clause n="14.2">
          Lorsqu&rsquo;une modification touche de façon importante la manière dont vos
          renseignements personnels sont recueillis, utilisés ou communiqués, Schedule Matcher en
          donnera avis à même le Service avant son entrée en vigueur et, lorsque la loi
          l&rsquo;exige, obtiendra votre consentement.
        </Clause>
      </Section>

      <Section title="15. Droit applicable et recours">
        <Clause n="15.1">
          La présente Politique est régie et interprétée conformément aux lois de {JURISDICTION_FR}.
        </Clause>
        <Clause n="15.2">
          Rien dans la présente Politique ne limite un droit ou un recours dont vous disposez en vertu
          de la loi applicable, y compris votre droit de déposer une plainte auprès de la Commission
          d&rsquo;acc&egrave;s &agrave; l&rsquo;information du Qu&eacute;bec ou du Commissariat à la
          protection de la vie privée du Canada.
        </Clause>
        <Clause n="15.3">
          Toute communication concernant la présente Politique doit être adressée à {OPERATOR_NAME},
          qui exploite Schedule Matcher, à {CONTACT_EMAIL}.
        </Clause>
      </Section>

      <Section title="16. Langue">
        <Clause n="16.1">
          La présente Politique est disponible en anglais et en français. En cas d&rsquo;incohérence
          ou de divergence entre les deux versions, la version française prévaut, conformément à la
          Charte de la langue française.
        </Clause>
        <Clause n="16.2">
          Vous choisissez la version française ou la version anglaise avant que le premier document
          vous soit présenté. Vous pouvez passer de l&rsquo;une à l&rsquo;autre en tout temps au
          moyen du sélecteur de langue situé au haut de cette page.
        </Clause>
      </Section>
    </>
  );
}

export default function PrivacyPage() {
  return (
    <LegalLayout titleEn="Privacy Policy" titleFr="Politique de confidentialité">
      {(lang) => (lang === 'fr' ? <PrivacyFr /> : <PrivacyEn />)}
    </LegalLayout>
  );
}
