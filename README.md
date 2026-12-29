# Playground Meet

Host video meetings for up to 25 people in your browser. Start a call now or schedule one with email reminders. Guests can join with a display name, sketch on a shared whiteboard, browse together and download a recap.

[**Open meet.tryplayground.net**](https://meet.tryplayground.net) · [**Host your first meeting**](#host-your-first-meeting) · [**Run locally**](#run-locally) · [**Deploy**](#deploy-and-verify) · [**Ownership and licensing**](#ownership-and-licensing)

![Two participants in the Wayfinding workshop with the meeting tools expanded on the right and the call controls below](docs/assets/guide/gallery.webp)

**What’s new** · [Invitations and link previews](#schedule-a-meeting) · [Email reminders and countdowns](#meeting-reminders) · [Avatars and participant sounds](#check-your-devices-and-avatar) · [Waiting room jazz](#admit-and-manage-people) · [More screenshots](#recent-interface-updates)

## Find a feature

| Before the call                                                  | In the room                                                                                                                           | After the call                                      |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| [Start, join or schedule](#host-your-first-meeting)              | [Call controls and mobile layout](#find-your-way-around-the-room)                                                                     | [Leave or end a meeting](#leave-and-open-the-recap) |
| [Accounts and meeting history](#find-a-meeting-again)            | [People and host controls](#admit-and-manage-people) · [Reactions](#react-or-request-to-speak)                                        | [Recap and downloads](#read-and-export-the-results) |
| [Camera, microphone and avatars](#check-your-devices-and-avatar) | [Chat and files](#send-a-message-file-or-location) · [Notes and bookmarks](#write-notes-and-bookmark-a-moment) · [Polls](#run-a-poll) | [What gets saved](#where-your-meeting-data-goes)    |
| [Local setup](#run-locally)                                      | [Whiteboard](#draw-and-diagram-together) · [Shared browser](#browse-and-present-together)                                             | [Troubleshooting](#troubleshooting)                 |
| [Deployment and tests](#deploy-and-verify)                       | [Captions and translation](#read-live-captions) · [Local recording](#record-a-meeting-locally)                                        | [Project guides](#project-guides)                   |

See [Recent interface updates](#recent-interface-updates) for current screenshots of scheduling, sign-in and the administrator workspace.

The meeting screenshots follow a fictional **Wayfinding workshop**. Mira hosts and Alex joins as a guest. The admin examples also use fictional data. Open any screenshot on GitHub to inspect the controls at full size.

## Host your first meeting

1. Choose **New meeting**, enter your name and a meeting name, then select **Start meeting**.
2. On the preview screen, check your devices and select **Join meeting**. You can join with both the microphone and camera off.
3. Select **Invite people** in the room header to copy the link. Send it to your guests so they can open the meeting directly.
4. The waiting room is on by default. When the guest selects **Ask to join**, open the participant count in the room header and choose **Admit** beside their name.

![Home page with meeting controls beside upcoming and recent meetings](docs/assets/guide/home.webp)

### Schedule a meeting

1. Choose **Schedule** for a 30-minute call. Enter a title and pick a date and time in your time zone. Guests see their local time when they open Meet.
2. In **Invite by email or @username**, separate guests with commas, for example `alex@example.com, @sam`. If prompted, verify your notification email with the code Meet sends you. You can leave the guest list empty and share the link yourself.
3. Select **Schedule meeting**, then **Copy invite link**. Guests can open the room early to check their devices.

<table>
  <tr>
    <th>Schedule and invite guests</th>
    <th>What guests see</th>
  </tr>
  <tr>
    <td valign="top"><img src="docs/assets/guide/schedule.webp" alt="Mira scheduling the workshop for 3:30 PM with an email address and a username" width="296"></td>
    <td valign="top">
      <p><strong>Shared link</strong></p>
      <img src="docs/assets/guide/link-preview.webp" alt="Wayfinding workshop link preview showing Saturday 19 December at 3:30 PM IST, UTC offset and 30-minute duration" width="460">
      <p><strong>In-app reminder</strong></p>
      <img src="docs/assets/guide/countdown.webp" alt="Workshop countdown with Mira’s name, Join meeting and Snooze 1 min" width="328">
    </td>
  </tr>
</table>

**Sharing a link.** Paste the meeting URL into WhatsApp, Telegram, Slack, Discord, LinkedIn or another app that supports link previews. A scheduled meeting’s preview includes the title, date, start time, time zone and duration. An instant meeting shows the title and how to join. The guest list, email addresses and private notes stay out of the preview. Each app decides what to display and may cache an older preview.

<details>
<summary>See the date picker and confirmation in a local example</summary>

<img src="docs/assets/guide/scheduled.webp" alt="Scheduled workshop with Copy invite link and Open meeting actions on localhost" width="340">

![Date picker with month navigation, calendar days, Today and Tomorrow](docs/assets/guide/schedule-calendar.webp)

</details>

### Find a meeting again

On the home page, open **Meetings → History** and choose **View all** to open **Your meetings**. While signed out, **Meetings** opens **History** directly. Search by title and filter by **Upcoming**, **Available** or **Ended**. Upcoming rows let you copy an invite. Available rooms let you join again. Ended rooms link to their recap. On a phone, tap the history heading on the home page to expand recent rooms.

![Your meetings with status filters, search, meeting icons and row actions](docs/assets/guide/history.webp)

**Guest or account?** A guest’s history belongs to their seven-day browser session. To keep those meetings across devices, choose **Sign in → Create an account** in the same browser before the session expires. Username-and-password registration carries the guest’s meetings into the account. Public accounts can also use **Continue with Google** when the operator has configured it. Administrators use their provisioned username and password. [Google sign-in and administrator setup](docs/LOCAL-DEVELOPMENT.md#google-sign-in) · [Playground SSO setup](docs/INTEGRATION.md)

<details>
<summary>See account creation, profile and phone history</summary>

<img src="docs/assets/guide/register.webp" alt="Create an account dialog with Google sign-in and username and password registration" width="340">

After you sign in, select your name in the header to open **Your account**, then choose **Sign out**.

![Signed-in account dialog with the option to sign out](docs/assets/guide/profile.webp)

![Expanded meeting history on a narrow phone screen](docs/assets/guide/phone-home.webp)

</details>

### Check your devices and avatar

Test your microphone and camera beneath **Camera preview**. Open **Avatar** and select the collection name to browse seven collections. Choose a portrait or select your initials to switch back. Your choice appears in camera-off tiles, the People panel and the recap roster.

![Prejoin screen showing Mira’s camera-off avatar, microphone and camera controls, and Join meeting](docs/assets/guide/preview.webp)

In a call, open **Device settings → Background**. Turn on your camera and choose **Blur** or one of 11 scenes. Select **Original** to restore the camera image. Background processing runs on your device and requires WebGL 2 and a compatible browser video pipeline.

Turn on **Participant sounds** for distinct cues when someone joins, leaves, steps away or returns. Hosts also hear a chime when a guest asks to join. **Speaking request chime** controls hand raises separately.

| Pick a portrait before joining                                                                                      | Adjust backgrounds and sounds during a call                                                                                                                             |
| ------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| <img src="docs/assets/guide/avatars.webp" alt="Alex selecting a portrait in the Sketchbook collection" width="296"> | <img src="docs/assets/guide/devices.webp" alt="Device settings with camera backgrounds and separate switches for participant sounds and speaking requests" width="388"> |

## Find your way around the room

| Where to look                  | What you can do                                                                                                                                                                                                                                                                                                    |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Header**                     | Open the participant count to see People, copy the invite, or open the recording indicator to see who is recording.                                                                                                                                                                                                |
| **Bottom toolbar**             | Toggle mic or camera, share your screen, react, request to speak, record, change devices or leave. The red phone opens the leave confirmation.                                                                                                                                                                     |
| **Right-hand tools**           | Expand the arrow to reveal labels for **Chat**, **Whiteboard**, **Notes**, **Polls**, **Transcript** and **Shared browser**. Select a tool to open it.                                                                                                                                                             |
| **Participant or screen tile** | Open fullscreen from a tile to focus on a person or screen share. The call controls stay within reach. Use the picker to switch tiles or **Exit fullscreen** to return to the gallery. Supported browsers also offer picture-in-picture for live video.                                                            |
| **Phone toolbar**              | The top row has **Mic**, **Camera**, **Leave**, **React** and **Chat**. The second row has **Board**, **Notes**, **Speak**, **Record** and **More options**. Open **More options** for screen sharing, devices, backgrounds, polls, transcript and shared browsing. Capture support depends on the mobile browser. |

![Fullscreen participant tile with a menu for choosing another participant](docs/assets/guide/fullscreen.webp)

### Admit and manage people

**Waiting room jazz.** While you wait, click the outer part of the spinning record to pause or play. Click the centre label to cycle through **Blue Hour** (swing), **Rio Drift** (bossa nova) and **Moonlit** (jazz waltz).

**People** separates waiting guests from admitted participants. As host, use the check mark to admit a guest and the cross to decline. For an admitted participant, **Mute** silences their microphone and **Remove** opens a confirmation. A muted participant can turn their microphone on again.

Expand **Host controls** to toggle the waiting room for new requests or **Lock meeting** to stop new people joining. Previously admitted participants can reconnect. A guest awaiting admission can return to preview. After admission, the joining screen connects them to the call.

| Guest waiting for admission                                                                                  | Host admitting the guest                                                                        |
| ------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| ![Alex waiting for approval with the vinyl player beside the camera preview](docs/assets/guide/waiting.webp) | ![Mira’s People panel with controls to admit or decline Alex](docs/assets/guide/admission.webp) |

<details>
<summary>See the admitted roster and the connection screen</summary>

![People panel after admission with host and guest portraits, moderation buttons and host controls](docs/assets/guide/people.webp)

![Joining the meeting status screen with the workshop title and Back to preview](docs/assets/guide/connecting.webp)

</details>

### React or request to speak

**React** opens your pinned reactions and a confetti button. A reaction appears briefly over the call. **Explore stickers** opens the searchable library. Switch collections to browse 3D portraits, city postcards or illustrated reactions. The portrait collection has **Tech figures** and **World leaders** filters. Use **Edit pins** to keep up to six favorites in this browser. [Artwork credits](public/reactions/credits.html)

**Request to speak** puts a request on your tile and beside your name in People. Select **Cancel request** when you’re finished. Participants can control the chime in their own device settings.

| Send a quick reaction                                                                                      | Browse or pin stickers                                                                                                 |
| ---------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| ![Quick reactions with confetti, pinned stickers and the library button](docs/assets/guide/reactions.webp) | ![Sticker library with a collection selector, portrait filters, search and Edit pins](docs/assets/guide/stickers.webp) |

<details>
<summary>See how a speaking request appears to others</summary>

![Alex’s camera-off tile with a Wants to speak indicator](docs/assets/guide/speak.webp)

</details>

## Send a message, file or location

Open **Chat** and check **Send to** before sending. **Everyone** posts to the room. Choosing an admitted person opens a direct conversation. Within the app, only the sender and recipient can access that thread and its attachments.

| Room conversation                                                                                       | Direct conversation                                                                                   |
| ------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| ![Everyone chat with two speakers, a location card and the composer tools](docs/assets/guide/chat.webp) | ![Direct chat with Alex selected and a message addressed to Mira](docs/assets/guide/direct-chat.webp) |

| Composer action | How it works                                                                                                                                                                                                                         |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Message**     | Type and use the send arrow. Use the copy control on a text message to copy it.                                                                                                                                                      |
| **Stickers**    | Search or browse the library. Pick a sticker to send it to the current conversation.                                                                                                                                                 |
| **Location**    | Type a place or address, or choose **Use my current location** and grant browser permission. Review it and choose **Send location**.                                                                                                 |
| **Files**       | Choose one or more files, or drop them on the panel. They upload to the selected conversation, up to 200 MB each. Recipients can download them. Supported images and videos have inline previews.                                    |
| **Paste**       | Paste text or an image into the composer with the keyboard, or use **Paste** where clipboard access is supported. Pasted images appear in a draft so you can remove one before sending. Open a received image to enlarge or copy it. |

<details>
<summary>See location sharing and the image viewer</summary>

| Choose a place                                                                                                                    | Inspect a shared image                                                                                    |
| --------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| ![Location dialog with a place field, current location option and separate Send location button](docs/assets/guide/location.webp) | ![A chat attachment opened at full size with the Copy image control](docs/assets/guide/image-viewer.webp) |

</details>

## Write notes and bookmark a moment

1. Open **Notes**. Under **Only me**, write a draft private to this tab.
2. Choose **Share to all** to show your note to participants. One person shares a live note at a time. Enable **Allow others to edit** if you want to write together.
3. **Stop sharing** withdraws the note. The author keeps their private text. A host can also stop a shared note. Leave it shared at meeting end if you want it included in the recap. Older meetings may also show **Saved meeting notes**.
4. For a timestamp, choose **Bookmarks** in the Notes header. Enter an optional label and select **Bookmark this moment**. Everyone can see it. Its author or the host can remove it. Bookmarks appear in the recap and Markdown export.

| A shared working note                                                                                 | A bookmarked decision                                                                                                          |
| ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| ![Mira’s shared route-planning note with collaborative editing enabled](docs/assets/guide/notes.webp) | ![Bookmarks panel with the timestamped East entrance selected bookmark and summary download](docs/assets/guide/bookmarks.webp) |

## Run a poll

The host opens **Polls → Create a poll**, enters a question with **two to six choices**, then selects **Open poll**. The Polls panel opens for other participants already in the call. Each participant gets one vote and can change it while the poll is open.

The check mark identifies your answer. Each answer row fills to its percentage of the votes. **Close poll** freezes the result. The Markdown summary includes the counts for each choice.

| Compose a question                                                                                           | Read the live result                                                                                                             |
| ------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| ![Host drafting a poll with two route choices and an Add choice control](docs/assets/guide/create-poll.webp) | ![Open poll with two votes split equally between the routes and the host’s selected answer checked](docs/assets/guide/poll.webp) |

<details>
<summary>See a closed poll</summary>

![Closed ballot showing the final vote percentages and Final results](docs/assets/guide/closed-poll.webp)

</details>

## Draw and diagram together

Open **Whiteboard** to draw on the room’s shared canvas. **Share to all** puts the board on everyone’s stage alongside the participants. Other admitted people can draw on it. **Stop sharing** ends the presentation and keeps the drawing. The fullscreen control gives the canvas more room.

![Shared whiteboard with a three-step flow, participant tiles, drawing tools and PDF export](docs/assets/guide/whiteboard.webp)

| Tool                           | How to use it                                                                                                                                                                                                                                   |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Pen, line, shapes and text** | Draw freehand, drag out a shape or connector, or click to place a multiline label. Choose an ink color and stroke weight. Hold **Shift** for circles, squares and aligned lines.                                                                |
| **Diagrams**                   | Search 18 templates across Workflows, Planning and Systems. Pick a thumbnail and select **Insert diagram**. Examples include a decision tree, swimlane, user journey, Kanban board, architecture diagram, risk matrix and entity relationships. |
| **Select and move**            | Drag a mark or an entire inserted diagram. Use pan, zoom and **Fit drawing** to find your way around the canvas.                                                                                                                                |
| **Snap to grid**               | Turn this on in **Drawing options** to align new drawings and text to the nearest grid dots. It helps line up boxes and connectors.                                                                                                             |
| **Eraser, undo and redo**      | Erase whole marks by dragging over them. Undo or redo your own marks. A diagram insertion counts as one operation. The person who made the latest erasure can use **Undo last erasure**. The host can clear the board after confirmation.       |
| **Export PDF**                 | Choose all marks, the current view or a custom area. Check the preview, then download a landscape PDF. The recap also offers the saved whiteboard when it contains marks.                                                                       |

| Choose a diagram                                                                                              | Choose what to export                                                                                           |
| ------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| ![Searchable template library showing diagram previews and category filters](docs/assets/guide/diagrams.webp) | ![PDF export preview with all marks, current view and custom area options](docs/assets/guide/board-export.webp) |

<details>
<summary>See the shape library, ink palette and drawing options</summary>

| Shapes and connectors                                                                                 | Ink colors                                                                   | Stroke and grid                                                                                                   |
| ----------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| ![Shape and connector tools including outlines and directional arrows](docs/assets/guide/shapes.webp) | ![Ink picker showing the twelve standard colors](docs/assets/guide/ink.webp) | ![Drawing options with stroke weights and an explanation of Snap to grid](docs/assets/guide/drawing-options.webp) |

</details>

## Browse and present together

Open **Shared browser** from the meeting tools.

1. Paste a website address or enter a topic in **Website or search**. Search results are private until you share a result or choose **Share results**.
2. Choose **Share link** to add a public HTTPS page to **Room links**. Everyone can open it in their own tab or copy the address. The room keeps the 12 latest links. Hosts and the person who shared a link can remove it.
3. For sites that allow embedding, use **Preview in Meet** on the latest shared link. **Annotate** shares marks with the room. Use **Close preview** to return to the links.
4. To show everyone the same page as you browse, select **Present a tab or window**. Open the page in a regular tab, then pick that tab or window in your browser’s capture picker. This also works for sites that block embedded previews. Select **Stop presenting** to finish.

![Guest’s gallery showing the presenter’s shared route slide and two participants](docs/assets/guide/screen-share.webp)

### Helium browser

For an ad-blocking presentation window on Windows, run `npm run setup:helium` once from this checkout. The script downloads the official x64 or ARM64 portable release, verifies its SHA-256 digest and registers the `meet-helium` URL handler for your Windows user. In **Browser options**, use **Open in Helium**, then choose the Helium **window** in the capture picker. On macOS or Linux, open Meet in Helium and use **Open separate window**. Viewers can watch from their usual browser. [Official Helium downloads](https://github.com/imputnet/helium)

## Read live captions

Open **Transcript**, select your **Spoken language**, then choose **Include my microphone**. Each speaker opts in separately, so an English speaker and a Hindi speaker can share one transcript. Muting pauses capture. **Stop my transcript** finishes the current phrase. Stop before changing languages.

- **English** includes Australian English. **Fast · Automatic** uses Parakeet. For difficult accents, try **Whisper Small** under **Caption settings**. If it falls behind, Meet switches to the faster English model. **Lite** offers live word previews with Vosk.
- **Hindi · हिन्दी** uses IndicConformer and saves the original Hindi text. Choose the main language you are speaking. Switching languages mid-sentence can reduce accuracy.
- **Show captions over the call** keeps captions visible when you close the panel. **Translate English to** adds a personal translation for English speech. Choose **Original speech** to turn translation off. Translations stay on your device.

Under **Meeting recap → Meeting transcript**, search the full saved transcript by speaker or word. Download **TXT** or **PDF** for reading and **SRT** or **VTT** for subtitles. Downloads contain all saved originals even when search is active. Timing starts at the beginning of the call. A recording started later may need a subtitle offset.

If a save fails, use **Retry save** or **Download unsaved captions** before leaving. Speech before opt-in, muted audio, and audio from other people who haven’t opted in won’t appear. Keep the tab open while the final words are saved.

| Speaker-by-speaker transcript                                                                                                               | Viewer’s language menu                                                                                                |
| ------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| ![Live transcript with the opt-in microphone button and timestamped English captions from Mira and Alex](docs/assets/guide/transcript.webp) | ![Translation menu with original speech and six target languages](docs/assets/guide/caption-settings.webp) |

<details>
<summary>Model downloads and recognition benchmark</summary>

The first dev start or build prepares the model assets. Each browser downloads the models it uses. Parakeet is about 142 MiB, Hindi about 150 MiB, Whisper Small about 260 MiB, the English Whisper fallback about 96 MiB, and a first translation needs a language pack of about 107–114 MiB plus the shared runtime. Allow the first download to finish. Recognition and translation require no paid inference service.

See the [recognition benchmarks and test procedure](docs/LOCAL-DEVELOPMENT.md#verify-captions) for Australian English and Hindi. Noise, overlapping voices, names and device speed can affect results.

</details>

## Record a meeting locally

1. Select **Record**. The dialog shows the format your browser supports and the estimated size.
2. Keep **Download on stop**, or use **Choose file** on a supported desktop browser to write directly to a file on your device. Choose the file before starting a long session.
3. Select **Choose meeting tab**, then select the tab containing this meeting in the browser picker. Enable tab audio to include media playing in that tab. The recording includes meeting voices and your unmuted microphone.
4. Select **Stop and save recording** and keep the tab open while saving finishes. Everyone in the room, including late arrivals, can open the recording indicator to see who is recording.

| Choose the destination                                                                                                            | See who is recording                                                                                      |
| --------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| ![Recording dialog with MP4, estimated size, Download on stop, Choose file and Choose meeting tab](docs/assets/guide/record.webp) | ![Recording details listing Mira as the participant saving a recording](docs/assets/guide/recorders.webp) |

| Destination          | What happens when you stop                                                                                                                                                                                                                                                            |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Download on stop** | The browser starts a download and keeps a recovery copy for this meeting on this device. In **Meeting recap → Local recordings**, download it again or delete the browser copy to reclaim space. Browser storage is limited to 512 MiB or the available quota, with a 32 MiB reserve. |
| **Choose file**      | Chunks go directly to the chosen file. This mode has no browser-copy limit or duplicate in the recap. The file is committed when saving finishes. Closing the browser early can lose it.                                                                                              |

Meet prefers native MP4 and offers a labeled WebM fallback. Capture targets 720p at 24 fps, roughly 720 MB per hour. It records the visible meeting tab, including panels, shared content and cameras. Encoding happens locally. The meeting service receives recording status, while the video stays on the recording device.

![Local recordings in the recap with a saved MP4, its size, download and delete controls](docs/assets/guide/recording-recovery.webp)

## Leave and open the recap

Select the **red phone** to review your choices. **Stay** returns to the call. **Leave meeting** takes just you to your recap. The host can choose **End meeting for everyone** to close the room and take other connected participants to theirs. A long-running room with only one person can also display an automatic end countdown. Another participant joining cancels that countdown.

| Confirm who is leaving                                                                                      | Open the recap                                                                                   |
| ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| ![Host confirmation showing Stay, Leave meeting and End meeting for everyone](docs/assets/guide/leave.webp) | ![Preparing your recap transition with the workshop title](docs/assets/guide/recap-loading.webp) |

### Read and export the results

The overview shows the room’s status, admitted participants, duration, saved message count and bookmarks. Select **Meeting summary** to download Markdown. Select **Whiteboard** to download a PDF when there are saved marks. Revisit the recap from **Your meetings → Ended → View recap**.

![Ended workshop recap with the Markdown summary, whiteboard PDF and four meeting statistics](docs/assets/guide/recap.webp)

| Recap section                           | What you can take away                                                                                                                                                                                                                                                                      |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Shared notes and bookmarks**          | Read the note left shared at the end and find labeled meeting timestamps. Both are included in the Markdown summary.                                                                                                                                                                        |
| **Meeting transcript**                  | Expand **Read saved transcript**, or download the full speaker transcript as TXT, PDF, SRT or VTT. After a group meeting, export can briefly wait for the participants’ final phrases. The Markdown summary also includes spoken highlights and the timestamped transcript.                           |
| **Participants and feedback**           | See who was admitted, choose a rating from one to five stars and optionally add written feedback. Select **Share feedback** to submit it.                                                                                                                                                   |
| **Outcomes from saved meeting records** | When present, action items show owners, due dates and completion status. The decision log keeps reasons and authors. Feedback markers preserve timestamped bugs, ideas and moments. The Markdown export also includes saved poll totals, product review briefs and ratings where available. |
| **Local recordings**                    | The recorder can recover or remove a browser copy on the device used to record. Other participants receive their own recap.                                                                                                                                                                 |

<details>
<summary>See the transcript, feedback form, saved outcomes and phone recap</summary>

![Shared notes and expanded saved speaker transcript with TXT and PDF controls](docs/assets/guide/recap-transcript.webp)

![Feedback form with four stars selected and an optional comment field](docs/assets/guide/feedback.webp)

![Saved workshop outcomes with a bookmark, discussion highlights, an assigned follow-up, a decision and a feedback marker](docs/assets/guide/outcomes.webp)

<img src="docs/assets/guide/phone-recap.webp" alt="Phone recap with the date beside the brand and four compact meeting statistics" width="320">

</details>

## Where your meeting data goes

| Data                                                    | Where it goes                                                                                                                                                                  |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Camera, microphone and screen share                     | LiveKit carries the media over encrypted WebRTC. Participants control when to publish their tracks.                                                                            |
| Private note and sticker pins                           | A private note belongs to the current meeting tab. Quick-reaction pins are saved in the browser.                                                                               |
| Chat and attachments                                    | The meeting database stores messages and files. Room chat is visible to admitted participants. Direct threads and their attachments are restricted to the two people involved. |
| Whiteboard, shared notes, polls, bookmarks and feedback | The meeting service saves shared room state. Admitted participants can access the recap and applicable exports.                                                                |
| Speech and translations                                 | The speaker’s browser processes their microphone. The room stores finalized original text, language, names and timing. The viewer’s browser translates English captions.              |
| Recordings                                              | The selected local file or the recorder’s browser holds the video. The server handles the visible recording status.                                                            |

Guest access follows the session cookie. Operators can schedule `npm run db:cleanup` to remove ended meetings older than 30 days. Downloads that people already saved remain on their devices. [Privacy information](https://meet.tryplayground.net/privacy) · [Security and data handling](docs/SECURITY.md)

The service also stores invitation visits, recorded connection intervals and account access changes for administrator reports. Opening an invite and connecting to the call are recorded separately. [Meeting activity and attendance](#review-attendance-and-end-a-meeting)

<details>
<summary>Read the in-app privacy explanation</summary>

![Privacy page explaining what the meeting service stores and how camera access and recording work](docs/assets/guide/privacy.webp)

</details>

## Keyboard shortcuts

| In the meeting                                       | With the whiteboard focused                                               |
| ---------------------------------------------------- | ------------------------------------------------------------------------- |
| **M** microphone · **V** camera · **S** share screen | **P** pen · **H** pan · **E** eraser                                      |
| **H** request to speak or cancel · **C** chat        | **V** select and move · **T** text · **L** line                           |
| **?** show shortcuts · **Esc** close the side panel  | **Arrow keys** pan · **+ / −** zoom · **Shift** constrain a shape or line |

<details>
<summary>See the in-room shortcut reference</summary>

![Keyboard shortcut dialog with microphone, camera, sharing, speaking, chat and close-panel keys](docs/assets/guide/shortcuts.webp)

</details>

## Google sign-in

On the home page, select **Sign in**, then choose **Continue with Google** below the black **Sign in** button. The same Google button appears below **Create account** in the registration form. Use the same Google account on another device to open your meeting history. Guests can still join a meeting by opening its invitation and entering a display name.

<img src="docs/assets/guide/google-sign-in.webp" alt="Welcome back dialog with Continue with Google below the black Sign in button" width="340">

If Google sign-in is unavailable on a self-hosted instance, check that both Google OAuth settings are loaded and that the registered callback matches the app’s origin, including its port. [Configuration and callback example](docs/LOCAL-DEVELOPMENT.md#google-sign-in)

## Administrator workspace

Sign in with a provisioned administrator username and password. On the home page, **Admin workspace** opens platform analytics. Select **Live monitor** in the home workspace for a quick view across the platform. Its **Full monitor**, **All meetings** and **Manage users** buttons lead directly to the corresponding tools. Operators can also open `/admin` directly. [Provision an administrator](docs/LOCAL-DEVELOPMENT.md#meeting-administrator)

Admins start with **Playground** as their display name and can edit **Your name** before joining. Designated Playground admin accounts also start with the black-on-white logo in their camera-off preview. In the avatar picker, **Playground logo** offers reverse and lime colorways, a sculpted logo and three team portraits.

<img src="public/meeting-avatars/playground_1.png" alt="Default admin meeting avatar, the black Playground mark on white" width="72">

### Read platform analytics

Use **Analytics** to see how many people have accounts, how many hosted or joined in the last seven days, and how many meetings were created, including scheduled rooms. **Meeting hours** measures recorded time that rooms were occupied. Three people attending the same 20 minutes contribute 20 meeting minutes.

The **Daily sign-ups** chart covers 14 UTC days. Expand **Daily totals** for exact counts. **Weekly engagement** compares two consecutive seven-day periods. **Retention** is the share of the previous period’s active users who returned. **Active user growth** is the percentage change in active users. A dash means the earlier period had no active users to use as a baseline.

![Analytics dashboard with four headline metrics, daily sign-ups and weekly retention and growth](docs/assets/guide/admin-analytics.webp)

### Monitor live meetings

Open **Live monitor** to see rooms with connected participants. Each row shows the host, connected headcount, elapsed time and the weakest connection signal reported in the last 75 seconds. **Signal pending** means there is no recent report. The monitor refreshes about every 15 seconds while visible, and the refresh button requests an update immediately.

Select a room title to inspect its attendance. To close the room from the monitor, select **End meeting** and confirm **End meeting for everyone**. For a room still awaiting its first participant, use **Meeting activity**.

![Live monitor showing three participants in Mira’s workshop, elapsed time, a good signal and the End meeting control](docs/assets/guide/admin-live.webp)

### Review attendance and end a meeting

Open **Meeting activity** and search by meeting title, host or attendee. **Attendees** counts distinct people who connected. **Link opens** counts visits to the invitation, including people who left before joining. Use **Next** and **Previous** to page through the results of the current search.

**The red End meeting button in this list acts immediately.** Check the room title and host before selecting it. It also works for rooms marked **Awaiting attendance**. A closed room shows a muted **Ended** button. If the room closes but the media service cannot confirm disconnection, use **Retry disconnection**. Attendance records and the recap remain available.

![Meeting activity with a black column header, search and room controls](docs/assets/guide/admin-activity.webp)

Open a meeting title for its report. **Attendance** lists each connection’s join time, leave time and duration. A reconnect can produce a second row for the same person. **Link opens** lists visits separately and can show an anonymous visitor. Attendance reporting requires the signed LiveKit webhook. [Webhook setup](docs/LOCAL-DEVELOPMENT.md#meeting-administrator)

<details>
<summary>See a meeting report with attendance and invitation visits</summary>

![Meeting report with creation and first connection times, individual attendance intervals and invitation visits](docs/assets/guide/admin-attendance.webp)

</details>

### Manage account access

Open **Users**, search by display name or username, then select the account. The profile shows registration, last sign-in, latest meeting activity and the meetings the person hosted or attended. Select a meeting title to open its attendance report.

For a regular account, **Suspend account** opens a confirmation. Suspension revokes its sessions and attempts to disconnect it from active rooms. **Restore access** lets the person sign in again. **Recent access changes** records who took each action and when. Administrator accounts are protected from these actions.

![Mira’s account profile with access status, sign-in dates, hosted and attended meetings, and the Suspend account control](docs/assets/guide/admin-user.webp)

## Calendar, invitations and booking links

The home screen opens on **Calendar**. The workspace tabs start with **Meetings**, followed by **Calendar** and, for signed-in users, **Invitations**. **Meetings** contains **Upcoming** and **History**. The bell in the header opens notifications and reminder preferences. Use **Schedule** in the meeting card for a quick 30-minute meeting, or select a date or time in **Calendar** to set a duration and add invitees.

![Calendar showing a month of meetings and an inline event preview](docs/assets/guide/calendar-event-preview.webp)

- **Calendar** shows month, week and day views. Pick a date or an hourly slot to schedule. Open **Search and time zone** to find an event or change the display zone. Select an event to see its status in a preview below the calendar, then open **Meeting details** to join, see responses, or save a private note.
- **Schedule meeting** asks for a title, time, duration and optional invitees. Use an `@username` for another member or an email address for a guest. Meeting options include a description, a reusable meeting type, weekly repeats and reminder times. Each occurrence has its own room and can be edited or cancelled separately.
- **Invitations** separates received and sent invitations. Open a received meeting to accept, decline or mark it tentative. The organiser sees each response. For an external address, use **Copy new RSVP link** and send it directly to that person. Generating another link replaces their previous one. Signing in with a verified matching Google email moves eligible guest invitations into that account.
- **Upcoming** groups meetings by day and shows a live countdown to the next call. Open a meeting to copy a formatted invitation, share it through email or WhatsApp, add it to Google or Outlook Calendar, or download an ICS file for Apple Calendar. Exports are snapshots. Download a new copy after a reschedule.
- In **Invite**, enter your name and meeting title. Use **Calendar duration** to choose how much time to reserve, then select **Create booking link**. The single-use link appears in the card ready to copy. Guests can type or browse times in their own time zone and sign in to confirm the booking. Availability starts at 24/7 and follows any hours or days the host saves in **Booking settings**. Both Playground Meet calendars update and both people get a notification.
- **Booking settings** also lets you publish a reusable page, set working hours, and choose meeting types. Guests can book from that page without an account and save a private receipt link to check approval, join or cancel.

![Public booking page with the host’s meeting types, working date and available times](docs/assets/guide/calendar-booking.webp)

### Meeting reminders

Open the bell in the header and choose **Reminder preferences**. You can use email, browser alerts or both.

**Email** works even when Meet is closed. Verify your notification address in **Schedule** or under **Email reminders**. Google users can use their verified address. Meet sends each recipient a separate message.

| When                                              | What Meet sends                                                                                                |
| ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| When you schedule a meeting or approve a booking  | A confirmation for the host and invitations for guests with email addresses.                                   |
| 60 minutes before, then 15 minutes before         | A reminder at each of those times. If you schedule 20 minutes ahead, only the 15-minute reminder is still due. |
| When the host connects at or after the start time | A notice that the meeting is live. The scheduled time alone doesn’t trigger this message.                      |

Under **Email reminders**, switch each reminder on or off independently. To mute just one meeting, use the link in its email. Changes and cancellations still arrive. **Do Not Disturb** applies to browser alerts and sounds.

**Browser alerts** start with a silent reminder 15 minutes before the meeting, followed by a short chime at five minutes, a ten-second ring at one minute and a final alert at the start. When the [countdown](#schedule-a-meeting) appears, choose **Join meeting** or **Snooze 1 min**, or dismiss the alert. You can change the timing, sound and volume. Keep Meet open and interact with the page once to enable timed sounds. **Enable desktop alerts** requests browser permission for Web Push. Delivery also depends on your device settings.

<details>
<summary>Configure email and Web Push on your own deployment</summary>

Email defaults to disabled. Use `MEET_MAIL_MODE=mock` locally for outbox tests. The [production setup](docs/VERCEL.md#meeting-email) covers sender verification, secrets, the minute scheduler, webhooks, backfill and shutdown.

The database stores schedule data, hashed guest tokens, per-user reminder jobs and push subscriptions. The application applies its additive schema when the database opens. The browser and push dispatcher claim reminders by account, occurrence and offset. Web Push generates its VAPID identity in the database when first enabled. Back up that database along with the application data. Operators can optionally provide `MEET_PUSH_PUBLIC_KEY`, `MEET_PUSH_PRIVATE_KEY` and `MEET_PUSH_CONTACT` to supply their own identity. Shared invitations use `MEET_PUBLIC_URL` when set and otherwise use the application's base origin. [Deployment settings](docs/VERCEL.md#invitations-and-routes)

</details>

## Run locally

You need Git, Node.js **22 or newer** and the LiveKit server. Development uses embedded PostgreSQL through PGlite under `.data/meet`. Use one application process with that data directory. [Official LiveKit releases](https://github.com/livekit/livekit/releases)

**1. Install the app and copy the development configuration.**

```sh
git clone https://github.com/PRABHMANNAT/playground-meet.git
cd playground-meet
npm ci
cp .env.example .env.local
```

In Windows PowerShell, use `Copy-Item .env.example .env.local` for the last line. Leave `DATABASE_URL` unset to use PGlite.

**2. Start the media server in one terminal.**

```sh
livekit-server --dev --bind 127.0.0.1
```

On Windows, run the downloaded LiveKit executable with the same flags.

**3. Start Meet in a second terminal, from the repository root.**

```sh
npm run dev
```

The first start downloads and verifies camera and speech assets, including translation packs. Open **localhost:3000** with the same hostname as `APP_URL`. To try the waiting room, open the invite in a private window and join with a second name. [Open local Meet](http://localhost:3000/) · [Local development guide](docs/LOCAL-DEVELOPMENT.md)

## Deploy and verify

The Next.js and TypeScript app handles identity, room state and exports. LiveKit handles real-time media. Production uses PostgreSQL. For Vercel, connect hosted PostgreSQL and a reachable LiveKit service. For a self-hosted stack, the deployment guide covers Docker, HTTPS, WebSockets and TURN. [Deploy on Vercel](docs/VERCEL.md) · [Self-host with Docker](docs/DEPLOYMENT.md)

```sh
npm run typecheck
npm test
npm run build
npm audit
```

With a disposable local app and LiveKit running, these checks create test rooms and exercise invite links, admissions, scheduling, collaboration and decoded media.

```sh
npm run test:links
npm run test:integration
npm run test:scheduling
npm run test:edges
npm run test:media
npx playwright install chromium
npm run test:calendar:browser
```

The health endpoint reports whether calling is configured. The media test verifies that a second participant actually receives audio and video. [Health endpoint](https://meet.tryplayground.net/api/health) · [Testing guide](docs/TESTING.md)

<details>
<summary>Meeting records and controls for integrations</summary>

The room action API also supports a host-controlled countdown (start, pause, resume or reset), assigned action items with optional due dates, decisions with reasons, and a host’s product review URL and task. Participants can add timestamped bug, idea and moment markers. The current call toolbar exposes six collaboration tools. Integrations can write these additional records, and the recap and summary surface the saved outcomes when present. The [outcomes screenshot](docs/assets/guide/outcomes.webp) uses example records created this way. [Action schemas](src/lib/schemas.ts) · [Role checks and handlers](src/lib/actions/index.ts) · [Summary contents](src/lib/summary.ts)

</details>

### Troubleshooting

| What you see                            | What to try                                                                                                                                                                                                                             |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Waiting for the host**                | Ask the host to open **People** and admit your name. An admitted guest can reconnect to a locked room.                                                                                                                                  |
| **Unable to connect**                   | Use **Try again** or **Back to preview**. For a local install, check the LiveKit process, media URL and credentials.                                                                                                                    |
| **No camera, microphone or audio**      | Check browser permissions, select the intended device and close apps holding the camera. If the browser blocks playback, use **Enable meeting audio** in the meeting header. A physical phone needs a trusted HTTPS origin for capture. |
| **A website opens separately**          | Use **Open in new tab**. If everyone needs to follow your clicks, present that tab or window.                                                                                                                                           |
| **A recap has no recording**            | Check the recording device and browser. If you chose a file, look in that folder. For a download, also check the browser’s downloads list.                                                                                              |
| **A local page loads but writes fail**  | Match the address bar to `APP_URL` exactly. `localhost` and `127.0.0.1` are different origins.                                                                                                                                          |
| **Meeting not found or page not found** | Recheck the invite or return to **Your meetings**. Open the history entry for an ended meeting to reach its recap.                                                                                                                      |

<details>
<summary>See the missing meeting and missing page screens</summary>

| Missing meeting                                                                                            | Unknown page                                                                                               |
| ---------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| ![Meeting not found screen with links to Meet and meeting history](docs/assets/guide/missing-meeting.webp) | ![Page not found screen with navigation back to Meet or meeting history](docs/assets/guide/not-found.webp) |

</details>

## Project guides

| Guide                                                                                                    | What it covers                                     |
| -------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| [Architecture](docs/ARCHITECTURE.md)                                                                     | Media transport, application requests and storage  |
| [Local development](docs/LOCAL-DEVELOPMENT.md) · [Testing](docs/TESTING.md)                              | Configuration, troubleshooting and the test suite  |
| [Vercel](docs/VERCEL.md) · [Docker](docs/DEPLOYMENT.md) · [Free-tier considerations](docs/FREE-TIERS.md) | Hosting choices and operational limits             |
| [Security](docs/SECURITY.md) · [Playground SSO](docs/INTEGRATION.md)                                     | Admission, authorization and identity integrations |
| [Avatar assets](docs/AVATAR-ASSETS.md) · [Third-party notices](THIRD-PARTY-NOTICES.md)                   | Artwork, fonts and attribution                     |

## Contributing and license

For a bug report, include the steps, browser, device and whether you were hosting or joining. For a feature request, describe what you wanted to do during the meeting. [Open an issue](https://github.com/PRABHMANNAT/playground-meet/issues)

### Ownership and licensing

**Prabhmannat Singh (CTO at Playground Sydney) and Playground Limited** jointly hold the copyright in Playground Meet’s original code and documentation. Together they have final authority over official project releases and licensing decisions. They publish the original code and documentation under the [MIT License](LICENSE).

Playground branding retains its trademark protections. Bundled fonts, artwork, models and dependencies are governed by their respective owners’ terms. [Third-party notices](THIRD-PARTY-NOTICES.md)

## Recent interface updates

### Meetings and calendar

**Meetings** puts **Upcoming** and **History** in one place beside the quick scheduler. The next meeting shows a countdown, local start time, duration and a **Join meeting** button. In **Calendar**, use the keyboard-accessible **Month**, **Week** and **Day** picker to switch views. Select an event for a slim white preview with its status, start time and duration, then choose **Meeting details** for the full event.

| Next meeting                                                                                                     | Calendar view picker                                                                                       |
| ---------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| ![Upcoming meetings with a next-meeting countdown and Join meeting button](docs/assets/guide/home-upcoming.webp) | ![Calendar view picker open with Month, Week and Day options](docs/assets/guide/calendar-view-picker.webp) |

![Selected calendar event with its status and timing in a white preview bar](docs/assets/guide/calendar-event-preview.webp)

While signed out, **Calendar** offers a direct **Sign in** button. **Meeting history** shows an empty state when the current browser session has no meetings. On **Your meetings**, row icons distinguish scheduled, available and ended rooms, with separate controls for joining, copying a link or opening a recap when available.

| Signed-out calendar                                                                            | Empty meeting history                                                                                  |
| ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| ![Signed-out calendar panel with a Sign in button](docs/assets/guide/calendar-signed-out.webp) | ![Meeting history with a bordered empty state and guidance](docs/assets/guide/home-history-empty.webp) |

### Account and reminders

**Continue with Google** sits below the primary action in the public sign-in and registration forms. Once signed in, open your name in the header to find **Sign out**. Open the bell and expand **Reminder preferences** to choose **Glass chime**, **Twin bell**, **Digital alarm** or **Morning rise**. Use **Preview** and **Stop** to test a sound, and **Enable desktop alerts** to request browser permission.

| Google sign-in                                                                                                    | Account menu                                                                                                     |
| ----------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| <img src="docs/assets/guide/google-sign-in.webp" alt="Continue with Google below the Sign in button" width="340"> | <img src="docs/assets/guide/profile.webp" alt="Compact account dialog with a black Sign out button" width="340"> |

<img src="docs/assets/guide/reminder-preferences.webp" alt="Reminder preferences with sound selection, volume, Do Not Disturb and desktop alert controls" width="500">

### Administrator workspace

The **Users** directory and **Meeting activity** use black column headers. **Users** shows access badges with a checkmark for active accounts, a shield for administrators and a lock for suspended accounts. Use **Back to Meet** to reach the home account menu when you want to sign out. **Live monitor** keeps ongoing meetings and connected participants in separate counters, with an **All meetings** shortcut to the activity list. **Analytics** groups the platform totals and the UTC reporting date in a black overview panel.

| User directory                                                                                                 | Meeting activity                                                                                          |
| -------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| ![User directory with a black header and icons for each access status](docs/assets/guide/admin-directory.webp) | ![Meeting activity table with a black header and meeting controls](docs/assets/guide/admin-activity.webp) |

| Live monitor                                                                                                  | Platform analytics                                                                                            |
| ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| ![Live monitor with separate counters and the All meetings shortcut](docs/assets/guide/admin-live-stats.webp) | ![Platform analytics with a black overview and four headline metrics](docs/assets/guide/admin-analytics.webp) |
