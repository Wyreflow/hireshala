# 📖 Mandatory: Read Documentation Before Starting Work

> ⚠️ **IMPORTANT — READ FIRST**



>
> **Before starting any development work, every developer must read the complete project documentation and README.**

Do not start coding immediately after cloning the repository.

## Required Process

Every developer must follow this order:

```text
Clone Repository
      ↓
Read README.md Completely
      ↓
Read Project Documentation
      ↓
Understand Project Structure
      ↓
Understand Git Branching Rules
      ↓
Understand Coding Guidelines
      ↓
Understand Development Setup
      ↓
Set Up Local Environment
      ↓
Start Development
```

## 📚 What You Must Read Before Development

Before writing or modifying any code, make sure you understand:

* [ ] `README.md`
* [ ] Project architecture and folder structure
* [ ] Frontend/Backend responsibilities
* [ ] Git branch strategy
* [ ] Branch naming conventions
* [ ] Pull Request workflow
* [ ] Commit message conventions
* [ ] Coding standards and guidelines
* [ ] Environment variable requirements
* [ ] Local development setup
* [ ] API documentation (for Backend/API work)
* [ ] Existing components/modules related to your task
* [ ] Testing requirements
* [ ] Deployment guidelines, if applicable

## 🚫 Do Not Start Development Before Reading

Incorrect:

```text
Clone Repository
      ↓
Immediately Start Coding ❌
```

Correct:

```text
Clone Repository
      ↓
Read Documentation
      ↓
Understand Requirements
      ↓
Understand Existing Code
      ↓
Create Feature Branch
      ↓
Start Development ✅
```

## 🎯 Why Is This Mandatory?

Reading the documentation before development helps developers:

* Understand the project architecture
* Follow the correct Git workflow
* Avoid modifying the wrong branch
* Avoid duplicate implementations
* Follow existing coding standards
* Understand naming conventions
* Prevent unnecessary code changes
* Reduce merge conflicts
* Avoid breaking existing functionality
* Understand API and frontend integration
* Maintain consistency across the project

## 👨‍💻 Developer Responsibility

Every developer is responsible for understanding the project's documentation before making changes.

If something is unclear:

1. First check the documentation.
2. Check the existing implementation.
3. Check related code/components.
4. Then ask the team/maintainer for clarification.

**Do not make assumptions about the architecture or workflow without checking the existing documentation first.**

---

### ⭐ Golden Rule

> **READ → UNDERSTAND → PLAN → DEVELOP → TEST → COMMIT → PUSH → PULL REQUEST**

**Never start development before reading the project documentation.**




# 🌿 Git Branching & Collaboration Workflow

## 📌 Repository Structure

This project uses **a single Git repository** with two dedicated branches for Frontend and Backend development.

```text
                         Git Repository
                              │
                 ┌────────────┴────────────┐
                 │                         │
             frontend                  backend
                 │                         │
        Frontend Development        Backend Development
```

### Branches

| Branch     | Purpose                          | Used By             |
| ---------- | -------------------------------- | ------------------- |
| `frontend` | Frontend application development | Frontend Developers |
| `backend`  | Backend/API development          | Backend Developers  |

> **Important:** Developers must clone the repository using the branch that corresponds to their role.

---

# 🎨 Frontend Developer Workflow

If you are a **Frontend Developer**, you must work with the `frontend` branch.

## 1. Clone the Frontend Branch

Clone the repository directly with the `frontend` branch:

```bash
git clone -b frontend https://github.com/wyreflowtechnologies/HireShala_202.git
```

Then enter the project directory:

```bash
cd /HireShala_202/Frontend
```

### Verify Your Branch

Run:

```bash
git branch
```

You should see:

```text
* frontend
```

The `*` indicates that you are currently working on the `frontend` branch.

---

## 2. Do Not Work Directly on `frontend`

The `frontend` branch is the **base/integration branch** for frontend development.

Do not directly make your feature changes on it.

Instead, create a separate feature branch from the latest `frontend` branch.

First update your branch:

```bash
git pull origin frontend
```

Then create your feature branch:

```bash
git checkout -b feature/<feature-name>
```

For example:

```bash
git checkout -b feature/login-page
```

Other examples:

```text
feature/navbar
feature/student-dashboard
feature/job-listing
feature/profile-page
```

---

## 3. Develop Your Feature

Now perform your frontend development on your feature branch.

For example:

```text
feature/login-page
        ↓
React Components
        ↓
Pages
        ↓
API Integration
        ↓
Responsive UI
```

Check your changes regularly:

```bash
git status
```

You can review your code changes with:

```bash
git diff
```

---

## 4. Commit Your Changes

After completing and testing your work:

```bash
git add .
```

Create a meaningful commit:

```bash
git commit -m "feat: add login page"
```

### Recommended Commit Format

```text
type: short description
```

Examples:

```text
feat: add login page
feat: add student dashboard
fix: resolve navbar responsive issue
ui: update job card design
refactor: improve authentication component
docs: update README
```

---

## 5. Push Your Feature Branch

Push your feature branch to the remote repository:

```bash
git push origin feature/login-page
```

---

## 6. Create a Pull Request

After pushing your branch, create a Pull Request.

### Frontend PR Rule

```text
Source:
feature/login-page

Target:
frontend
```

The flow should always be:

```text
feature/login-page
        │
        │ Pull Request
        ↓
    frontend
```

### ❌ Incorrect

```text
feature/login-page
        │
        ↓
     backend
```

A frontend feature must **never** be merged into the `backend` branch.

---

# ⚙️ Backend Developer Workflow

If you are a **Backend Developer**, you must work with the `backend` branch.

## 1. Clone the Backend Branch

Clone the repository directly with the `backend` branch:

```bash
git clone -b backend https://github.com/wyreflowtechnologies/HireShala_202.git
```

Then enter the project directory:

```bash
cd /HireShala_202/Backend
```

### Verify Your Branch

Run:

```bash
git branch
```

You should see:

```text
* backend
```

The `*` indicates that you are currently working on the `backend` branch.

---

## 2. Do Not Work Directly on `backend`

The `backend` branch is the **base/integration branch** for backend development.

Do not directly make your feature changes on it.

First update the branch:

```bash
git pull origin backend
```

Then create a feature branch:

```bash
git checkout -b feature/<feature-name>
```

For example:

```bash
git checkout -b feature/login-api
```

Other examples:

```text
feature/register-api
feature/job-api
feature/student-api
feature/authentication
feature/profile-api
```

---

## 3. Develop Your Feature

Now implement your backend functionality.

For example:

```text
feature/login-api
        ↓
API Development
        ↓
Business Logic
        ↓
Database
        ↓
Authentication
        ↓
Testing
```

Before creating a PR, make sure your API and related functionality are properly tested.

---

## 4. Commit Your Changes

Check your changes:

```bash
git status
```

Add your changes:

```bash
git add .
```

Commit:

```bash
git commit -m "feat: add login API"
```

Examples:

```text
feat: add registration API
feat: add job listing API
fix: resolve JWT authentication issue
fix: handle invalid login credentials
refactor: improve user service
test: add authentication API tests
```

---

## 5. Push Your Feature Branch

Push your branch:

```bash
git push origin feature/login-api
```

---

## 6. Create a Pull Request

Create a Pull Request after pushing your feature branch.

### Backend PR Rule

```text
Source:
feature/login-api

Target:
backend
```

The flow should always be:

```text
feature/login-api
        │
        │ Pull Request
        ↓
     backend
```

### ❌ Incorrect

```text
feature/login-api
        │
        ↓
     frontend
```

A backend feature must **never** be merged into the `frontend` branch.

---

# 🔄 Complete Development Workflow

Both teams follow the same Git process, but they use different base branches.

## Frontend

```text
Repository
     ↓
frontend
     ↓
Create Feature Branch
     ↓
feature/login-page
     ↓
Development
     ↓
Testing
     ↓
Commit
     ↓
Push
     ↓
Pull Request
     ↓
frontend
     ↓
Code Review
     ↓
Merge
```

## Backend

```text
Repository
     ↓
backend
     ↓
Create Feature Branch
     ↓
feature/login-api
     ↓
Development
     ↓
Testing
     ↓
Commit
     ↓
Push
     ↓
Pull Request
     ↓
backend
     ↓
Code Review
     ↓
Merge
```

---

# 📊 Branch Responsibility

| Activity            | Frontend Developer   | Backend Developer   |
| ------------------- | -------------------- | ------------------- |
| Clone Branch        | `frontend`           | `backend`           |
| Base Branch         | `frontend`           | `backend`           |
| Feature Branch      | `feature/frontend-*` | `feature/backend-*` |
| Development         | Frontend             | Backend             |
| Pull Request Target | `frontend`           | `backend`           |
| Code Review         | Frontend Team        | Backend Team        |
| Merge Into          | `frontend`           | `backend`           |

---

# 🔐 Important Branch Rules

### Rule 1 — Clone the Correct Branch

Frontend developers:

```bash
git clone -b frontend <REPOSITORY_URL>
```

Backend developers:

```bash
git clone -b backend <REPOSITORY_URL>
```

---

### Rule 2 — Never Develop Directly on Base Branches

❌ Avoid:

```text
frontend → direct development
backend → direct development
```

✅ Use:

```text
frontend
   ↓
feature/frontend-feature
```

and:

```text
backend
   ↓
feature/backend-feature
```

---

### Rule 3 — PR Must Go to the Correct Branch

Frontend:

```text
feature/frontend-* → frontend
```

Backend:

```text
feature/backend-* → backend
```

Never mix them.

---

### Rule 4 — Always Pull Before Creating a Feature Branch

Frontend:

```bash
git checkout frontend
git pull origin frontend
```

Backend:

```bash
git checkout backend
git pull origin backend
```

Then create your feature branch.

This ensures your feature branch starts from the latest code.

---

### Rule 5 — Keep Feature Branches Focused

One feature branch should ideally represent **one logical task**.

Good:

```text
feature/login-page
```

Bad:

```text
feature/login-navbar-dashboard-payment-profile
```

Do not combine unrelated features into one branch.

---

### Rule 6 — Never Commit Secrets

Never commit:

```text
.env
.env.local
.env.production
API keys
Passwords
JWT secrets
Database credentials
Private tokens
```

Use `.env.example` for documenting required environment variables.

---

# 🧹 After Pull Request Is Merged

Once your Pull Request has been reviewed and merged, you should remove the feature branch.

Delete local branch:

```bash
git branch -d feature/login-page
```

Delete remote branch:

```bash
git push origin --delete feature/login-page
```

Then update your base branch.

### Frontend

```bash
git checkout frontend
git pull origin frontend
```

### Backend

```bash
git checkout backend
git pull origin backend
```

---

# ⚔️ Merge Conflict Handling

If conflicts occur, do not panic or force-push blindly.

First make sure your base branch is up to date.

### Frontend

```bash
git checkout frontend
git pull origin frontend

git checkout feature/login-page
git merge frontend
```

Resolve the conflicts in the affected files.

Then:

```bash
git add .
git commit -m "fix: resolve merge conflicts"
git push origin feature/login-page
```

Your existing Pull Request will update automatically.

### Backend

```bash
git checkout backend
git pull origin backend

git checkout feature/login-api
git merge backend
```

Resolve conflicts and then:

```bash
git add .
git commit -m "fix: resolve merge conflicts"
git push origin feature/login-api
```

---

# 📝 Pull Request Checklist

Before creating a Pull Request, make sure:

### General

* [ ] Correct base branch selected
* [ ] Feature branch created from latest base branch
* [ ] Code works locally
* [ ] Changes have been tested
* [ ] No unnecessary files are included
* [ ] No secrets or credentials are committed
* [ ] Commit messages are meaningful
* [ ] PR title clearly describes the change
* [ ] PR description explains what was changed

### Frontend

* [ ] UI is responsive
* [ ] No unwanted `console.log`
* [ ] No broken components
* [ ] API integration tested
* [ ] Existing functionality still works
* [ ] Build passes successfully

### Backend

* [ ] API tested
* [ ] Authentication tested
* [ ] Validation implemented
* [ ] Error handling implemented
* [ ] Database changes checked
* [ ] Migrations checked
* [ ] Tests pass
* [ ] Existing APIs still work

---

# 🚀 Quick Command Reference

## 🎨 Frontend Developer

### Clone

```bash
git clone -b frontend <REPOSITORY_URL>
cd <PROJECT_NAME>
```

### Update Base Branch

```bash
git pull origin frontend
```

### Create Feature Branch

```bash
git checkout -b feature/login-page
```

### Commit

```bash
git add .
git commit -m "feat: add login page"
```

### Push

```bash
git push origin feature/login-page
```

### Pull Request

```text
feature/login-page → frontend
```

---

## ⚙️ Backend Developer

### Clone

```bash
git clone -b backend <REPOSITORY_URL>
cd <PROJECT_NAME>
```

### Update Base Branch

```bash
git pull origin backend
```

### Create Feature Branch

```bash
git checkout -b feature/login-api
```

### Commit

```bash
git add .
git commit -m "feat: add login API"
```

### Push

```bash
git push origin feature/login-api
```

### Pull Request

```text
feature/login-api → backend
```

---

# 🎯 Final Rule — Remember This

The project has **one repository but two development branches**.

```text
                    ONE REPOSITORY
                         │
              ┌──────────┴──────────┐
              │                     │
          FRONTEND               BACKEND
          `frontend`             `backend`
              │                     │
              ↓                     ↓
       Frontend Developer    Backend Developer
              │                     │
              ↓                     ↓
      feature/frontend-*     feature/backend-*
              │                     │
              ↓                     ↓
             PR                    PR
              │                     │
              ↓                     ↓
          `frontend`             `backend`
```

### ⭐ One-Line Rule

```text
Frontend Developer:
clone frontend → create feature branch → PR to frontend

Backend Developer:
clone backend → create feature branch → PR to backend
```

**Do not mix Frontend and Backend branches.**

