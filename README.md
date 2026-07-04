# oCalendar

![Status](https://img.shields.io/badge/status-active-success)
![License](https://img.shields.io/badge/license-MIT-blue)

oCalendar is a free, open source alternative to Calendly. It is built for people who want full control of their scheduling data without paying a monthly subscription.

It runs entirely on Google Sheets and Google Apps Script. There are no servers to maintain, no hidden fees, and no third party holding your calendar hostage. Just you, your spreadsheet, and your rules.

---

## What is oCalendar?

oCalendar lets people book time with you through a simple web page. It handles slot selection, calendar invites, and confirmation emails automatically. It is built on tools you probably already use: Google Sheets, Google Calendar, and Gmail.

It is ideal for freelancers, consultants, coaches, and small business owners who want a clean booking tool with zero recurring cost.

Unlike Calendly, you do not install anything on a server or hand your data over to another company. Your availability, bookings, and settings all live in a Google Sheet that you fully control.

---

## What you can do with it

- **No server required.** It runs on Google Sheets, so no extra hardware or hosting is needed.
- **Calendar sync.** Every booking automatically lands in your Google Calendar.
- **Automatic email confirmations.** Clients get a confirmation email the moment they book.
- **Rescheduling.** Users can change their appointment if plans shift.
- **Your branding.** Set your business name and pick your colors.
- **Flexible availability.** Choose which weekdays and time slots you are open.

---

## Screenshots

### Availability Configuration
Set your open hours and days directly in the spreadsheet. if you delete a row it means your users can't book the day e.g deleting Wednesday means users can only book other days. you can also adjust the time

<img src="images/availabilty.png" alt="Availability settings" width="600">

### Booking List
All appointments are logged in the spreadsheet for easy reference.

<img src="images/bookinglist.png" alt="Booking list" width="600">

### Confirmation Email
Users get an instant email confirmation when they book.

<img src="images/bookingconfirmedemail.png" alt="Booking confirmation email" width="600">

### Spreadsheet Settings
Configure the app and paste your web page link in one place.

<img src="images/spreadsheet_settings.png" alt="Spreadsheet settings" width="600">

---

## Getting Started

### What you'll need

- A Google account
- A Google Sheet (you'll create this in Step 1)

That's it. No coding knowledge is required.

---

### Setup Guide

#### Step 1: Create a new Apps Script project

Open a new Google Spreadsheet, then:

1. Click **Extensions → Apps Script** in the menu bar.
2. Click **Project Settings** on the left.
3. Turn on **"Show appsscript.json manifest file in editor"**.

> **What is Apps Script?** It's a free Google tool that adds extra features to Sheets, Docs, and other Google apps. You don't need to know how to code. You just copy and paste.

#### Step 2: Add the code files

In the Apps Script editor, create two files:

1. Click **Editor → appsscript.json** and paste the contents from the `appsscript.json` file in this folder.
2. Click **Code.gs** and paste the contents from `code.gs`.
3. Click the **+** button, choose **HTML**, and name the file `Index` (with a capital I).

#### Step 3: Enable Google services

1. Click **Services → +**.
2. Add **Google Calendar API**.
3. Click **Services → +** again.
4. Add **Gmail API**.

These let the app read your calendar and send emails on your behalf.

#### Step 4: Run setup

Reload your spreadsheet so the new **📅 oCalendar** menu appears in the menu bar. Open it and click **Run setup**.

The first time you run it, Google asks you to approve permissions. This is safe because it's your own app, running under your own account. Approve them.

Setup creates three tabs for you: **Availability**, **Bookings**, and **Settings**. Open the **Settings** tab to set your business name, colors, and other preferences, and use the **Availability** tab to choose your open days and time slots.

#### Step 5: Deploy as a web app

1. Click **Deploy → New deployment**.
2. Under **Select type**, choose **Web app**.
3. Set **Execute as** to **Me (your email)**.
4. Set **Who has access** to **Anyone**.
5. Click **Deploy**.

Google will give you a web page link that looks like `https://script.google.com/macros/s/.../exec`. Copy it.

#### Step 6: Add your booking link

Back in your spreadsheet, open the **📅 oCalendar** menu and click **Show booking link**. Paste the `/exec` link from Step 5 and click **Save**. (You can also paste it straight into the `web_app_url` row of the **Settings** tab.)

That's it. Your scheduling page is live. Share the link with anyone who might want to book time with you.

---

## Configuration

You can change most things right from the spreadsheet:

- **Availability tab:** add or remove days and time slots. Deleting a row removes that slot from your booking page.
- **Settings tab:** update your business name, colors, and other preferences.

---

## Available Weekdays

Use the full weekday name when setting availability, like this:

```
Monday
Tuesday
Wednesday
```

---

## What powers it

| Part | Technology |
|------|-----------|
| Booking page | HTML, CSS, and basic JavaScript |
| Backend logic | Google Apps Script |
| Data storage | Google Sheets |
| Calendar | Google Calendar API |
| Email | Gmail API |

---

## License

MIT
