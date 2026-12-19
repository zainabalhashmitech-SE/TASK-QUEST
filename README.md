# Quest For Campus Progress

TASK QUEST – Complete Web Application Development Prompt

Act as a professional full-stack web developer and UI/UX designer. Build a fully functional, modern, and interactive student task management website called TASK QUEST.

1. Project Overview

TASK QUEST is a gamified task management web application designed specifically for university and college students. Its purpose is to help students organize their academic responsibilities, manage deadlines, track their progress, and stay motivated through a reward system.

Unlike traditional task management applications, TASK QUEST makes productivity more engaging by introducing XP (Experience Points), levels, achievements, and progress tracking.

The website should be practical, easy to use, visually attractive, and fully functional.

2. Technology Requirements

Use the following technologies:

HTML5 for the website structure.

CSS3 for styling, animations, and responsive design.

Vanilla JavaScript for all functionality and interactions.

Node.js and Vite as the development environment.

Important:

Do not use React, Angular, Vue, or other frontend frameworks.

Keep the project organized into separate HTML, CSS, and JavaScript files.

Write clean, readable, and well-structured code.

The application must run locally using Vite.

3. Website Design and User Interface

Create a modern, attractive, student-friendly interface.

Design requirements:

Professional and modern dashboard.

Clean layout with good spacing.

Comfortable colors that are easy on the eyes.

Consistent typography and icons.

Smooth transitions and subtle animations.

Responsive design for laptops, tablets, and mobile phones.

Use cards, rounded corners, and clear visual indicators.

Include a sidebar for easy navigation.

Suggested visual theme:

Primary color: Dark purple or deep blue.

Secondary color: Soft lavender.

Accent color: Gold or yellow for XP and achievements.

Background: Light neutral color.

The design should feel like a modern productivity application with a gaming-inspired experience, without looking like a complicated video game.

4. Core Features and Functional Requirements

Implement ALL the following features:

1. Add Task

Allow students to create new tasks with:

Task title.

Task description (optional).

Due date and time.

Difficulty level: Easy, Medium, or Hard.

Include form validation and prevent users from adding empty tasks.

2. Edit Task

Allow students to edit existing task information, including the title, description, deadline, and difficulty.

3. Delete Task

Allow students to delete tasks they no longer need.

Display a confirmation message before deleting a task.

4. Complete Task

Allow students to mark tasks as completed.

When a task is completed:

Update its status.

Award XP based on its difficulty.

Update the student's total XP.

Update their level and progress bar.

Check whether a new achievement has been unlocked.

Important: Each task must award XP only once. Prevent users from receiving additional XP by repeatedly clicking the complete button.

5. Dashboard

Create a main dashboard that displays:

Welcome message.

Total number of tasks.

Pending tasks.

Completed tasks.

Overdue tasks.

Total XP earned.

Current level.

XP progress bar.

Recent tasks.

Upcoming deadlines.

Use visually attractive statistic cards and progress indicators.

6. Task Filters

Provide functional filters that allow students to organize tasks according to their status:

All Tasks.

Pending.

Completed.

Overdue.

The displayed task list must update immediately when a filter is selected.

7. Reminders and Notifications

Implement an in-app reminder system.

Identify tasks with approaching deadlines.

Highlight overdue tasks.

Display notifications for upcoming deadlines.

Show a clear warning for overdue tasks.

Avoid repeatedly displaying the same notification unnecessarily.

8. XP Points System

Create a gamification system where students earn experience points after completing tasks.

Use the following XP rewards:

DifficultyXP RewardEasy10 XPMedium20 XPHard30 XP

Display the total XP prominently on the dashboard.

9. Levels System

Implement a level progression system.

Every 50 XP earned increases the student's level by one.

Start the student at Level 1.

Display the current level.

Show how many XP points are needed to reach the next level.

Update the level automatically whenever the student earns XP.

10. Progress Bar

Create a dynamic progress bar that visually represents the student's progress toward the next level.

The progress bar must:

Update automatically when XP is earned.

Display the current XP and the XP required for the next level.

Show the percentage of progress.

Animate smoothly when its value changes.

11. Achievements System

Create an achievements section with unlockable badges.

Include at least the following achievements:

First Step: Complete your first task.

Productive Student: Complete five tasks.

Task Master: Complete ten tasks.

Hard Worker: Complete five Hard tasks.

Level Up: Reach Level 5.

Display locked achievements in a different style from unlocked achievements.

When an achievement is unlocked, display a congratulatory notification.

12. Save Tasks and Progress

This feature is extremely important.

Use the browser's localStorage to automatically save:

All tasks.

Task titles and descriptions.

Due dates.

Difficulty levels.

Completion statuses.

Total XP.

Current level.

Unlocked achievements.

Requirements:

Save changes automatically.

Restore all information when the user reopens or refreshes the website.

Ensure XP is not duplicated after refreshing.

Do not reset the student's progress when closing the browser.

The application must work without requiring a database or user account.

5. Website Pages and Navigation

Organize the application into the following sections:

1. Dashboard

Overview of tasks and academic progress.

XP, levels, and progress bar.

Upcoming deadlines and recent activities.

2. My Tasks

Add, edit, and delete tasks.

Mark tasks as completed.

Filter tasks by status.

Display task difficulty and deadlines.

3. Achievements

Display all available achievement badges.

Show unlocked and locked achievements.

Display achievement descriptions.

4. Progress

Show total XP.

Current level.

Progress toward the next level.

Completed tasks statistics.

Overall productivity overview.

Make navigation smooth and ensure all sections work correctly.

6. User Experience and Interactions

Make the application interactive and engaging.

Include:

Smooth hover effects.

Animated XP counter.

Progress bar animations.

Success notifications when completing tasks.

Achievement-unlocked notifications.

Confirmation dialogs when deleting tasks.

Empty-state messages when there are no tasks.

Clear visual differences between pending, completed, and overdue tasks.

All buttons, filters, navigation links, and forms must work correctly.

Do not create decorative buttons that have no functionality.

7. Development and Quality Requirements

Before completing the project, test all major functionalities.

Verify that:

Students can add new tasks.

Students can edit existing tasks.

Students can delete tasks.

Students can complete tasks.

XP is awarded correctly according to task difficulty.

XP is awarded only once per task.

Levels increase after every 50 XP.

The progress bar updates correctly.

Achievements unlock when their conditions are met.

Task filters work correctly.

Overdue and upcoming tasks are identified correctly.

All data remains saved after refreshing or reopening the website.

The website works on different screen sizes.

Fix any errors or broken functionality before considering the project complete.

8. Final Deliverables

Provide:

A complete working website.

All source code files.

An organized project folder.

A functional dashboard.

All 12 requested features.

Instructions for installing dependencies and running the project using Vite.

Do not deliver only a design prototype or static HTML pages. Build a genuinely functional application.

Final Objective

The goal is to create a streamlined but professional student productivity application that combines traditional task management with gamification.

Prioritize functionality, simplicity, usability, and visual quality. Make sure every feature works together as one integrated system.

Project Name: TASK QUEST

Tagline: Turn Your Tasks Into Achievements!

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://quest-for-campus-progress.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/e5a46b3d-111c-5785-a01c-a90d6a6f0841).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
