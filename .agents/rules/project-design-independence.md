
---
trigger: always_on
glob:
description: Enforce product-specific UI and UX design instead of generic dashboard templates.
---

# PROJECT DESIGN INDEPENDENCE RULE

## 1. Understand Before Designing
Before implementing any frontend:
- Understand the project's problem statement.
- Identify target users and their actual workflows.
- Identify the project's core functionality.
- Determine the most suitable interface architecture for its domain.

## 2. No Automatic Dashboard Templates

Never automatically reuse the standard SaaS dashboard structure.

Do not default to:
- Left sidebar navigation.
- Generic KPI cards.
- Three-column card grids.
- Analytics charts.
- Dark navy backgrounds.
- Cyan and purple gradients.
- Glowing buttons.
- Identical rounded-card layouts.

These patterns are allowed only when they genuinely serve the product.

## 3. Independent Product Identity

Every NEW project must have its own:
- Visual identity.
- Color palette.
- Typography.
- Navigation architecture.
- Page layouts.
- Interaction patterns.
- Information hierarchy.
- Domain-specific visualizations.

Design the interface around the product, not around previous projects.

## 4. Functional Creativity

Explore suitable design approaches, including:
- Interactive workspaces.
- Timeline-based interfaces.
- Graph-based exploration.
- Map-based interfaces.
- Editorial layouts.
- Command-center interfaces.
- Workflow-oriented interfaces.
- Data exploration environments.

Choose only what makes sense for the actual product.

## 5. Code Reusability vs Design Reusability

- Reuse good code architecture where appropriate.
- Reuse reliable security and testing patterns.
- Do not blindly reuse visual components across unrelated products.
- Build components around each project's design system.

## 6. Existing Project Protection

Do not unnecessarily redesign an existing project's established interface.

When working on an existing project, preserve its approved identity unless the user explicitly requests a redesign.

## 7. Design Approval

Before major frontend implementation:
1. Present the design concept.
2. Explain the UX architecture.
3. Describe the navigation structure.
4. Explain the visual identity.
5. Present the key page layouts.
6. Wait for user approval.

## FINAL REQUIREMENT

Every new application must look and feel like an independently designed product.

Never produce another project's interface with a different logo, name, and content.
