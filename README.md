# oCalendar

![Status](https://img.shields.io/badge/status-active-success)
![License](https://img.shields.io/badge/license-MIT-blue)

> **Key search terms:** Calendly alternative | self-hosted scheduling | open source booking tool | free appointment calendar | small business booking | service business bookings | DIY scheduling | own your scheduling data | no subscription | open source alternative

oCalendar is a **Calendly alternative** built for people who want to own their scheduling data. It's an **open source booking tool** that gives you **booking links** for your calendar without handing control—or your monthly bill—to a third party.

A **self-hosted scheduling** solution at its core, it runs entirely on Google Sheets and Apps Script. No servers to maintain, no subscriptions, no gatekeepers. Just you, your calendar, and full control over how appointments get booked.

---

## What is oCalendar?

oCalendar lets people **book time with you** through a clean web page, handling everything from slot selection to confirmation emails. It's built on tools you probably already use: Google Sheets, Google Calendar, and Gmail.

As an **open source alternative** to paid scheduling platforms, it's designed for freelancers, consultants, coaches, and small business owners who want **free appointment calendar** functionality with zero recurring costs.

**Unlike Calendly**, you don't install anything on a server or pay a monthly fee. Your availability, bookings, and settings live in a Google Sheet that you fully control. It's a true form of **own your scheduling data**.

---

## What you can do with it

- **No server required** — this **self-hosted scheduling** tool runs on Google Sheets, no hardware needed
- **Calendar sync** — every booking automatically lands in your Google Calendar
- **Automatic email confirmations** — clients get a checkout-style confirmation the moment they book
- **Rescheduling** — users can change their appointment if plans shift
- **Your branding** — set your business name and pick your colors
- **Flexible availability** — choose which weekdays and time slots you're open

Perfect as an **appointment booking tool** for **small business** owners, freelancers, and anyone offering **service business bookings**.

---

## Screenshots

### Availability Configuration
Set your open hours and days directly in the spreadsheet.

![Availability settings](images/availabilty.png)

### Booking List
All appointments are logged in the spreadsheet for easy reference.

![Booking list](images/bookinglist.png)

### Confirmation Email
Users get an instant email confirmation when they book.

![Booking confirmation email](images/bookingconfirmedemail.png)

### Spreadsheet Settings
Configure the app and paste your web page link in one place.

![Spreadsheet settings](images/spreadsheet_settings.png)

---

## Getting Started

### What you'll need

- A Google account
- A Google Sheet (you'll create this during setup)

That's it. No coding knowledge required.

---

### Setup Guide

#### Step 1 — Create a new Apps Script project

Open a new Google Spreadsheet, then:

1. Click **Extensions → Apps Script** in the menu bar
2. Click **Project Settings** on the left
3. Turn on **"Show appsscript.json manifest file in editor"**

> **What is Apps Script?** It's a free Google tool that adds extra features to Sheets, Docs, and other Google apps. You don't need to know how to code—you just copy and paste.

#### Step 2 — Add the code files

In the Apps Script editor, create two files:

1. Click **Editor → appsscript.json** and paste the contents from the `appsscript.json` file in this folder
2. Click **Code.gs** and paste the contents from `code.gs`
3. Click the **+** button, choose **HTML**, and name the file `Index` (with a capital I)

#### Step 3 — Enable Google services

1. Click **Services → +**
2. Add **Calendar API**
3. Click **Services → +** again
4. Add **Gmail API**

These let the app read your calendar and send emails on your behalf.

#### Step 4 — Deploy as a web app

1. Click **Deploy → New deployment**
2. Under **Select type**, choose **Web app**
3. Set **Execute as** to **Me (your email)**
4. Set **Who has access** to **Anyone**
5. Click **Deploy**

Google will give you a web page link that looks like `https://script.google.com/...`. Copy it—you'll paste it into your spreadsheet in the next step.

#### Step 5 — Run the setup wizard

Back in your spreadsheet, you'll see a new menu item called **oCalendar**. Open it and click **Setup Wizard**. Follow the prompts to:

- Allow Google permissions (this is safe—it's your own app)
- Paste the web page link from Step 4 when asked

That's it! Your scheduling page is live. Share the link with anyone who might want to book time with you.

---

## Configuration

You can change most things right from the spreadsheet:

- **Availability tab** — add or remove days and time slots. Deleting a row removes that slot from your booking page.
- **Settings tab** — update your business name, colors, and other preferences.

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
