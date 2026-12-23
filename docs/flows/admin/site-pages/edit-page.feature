@flow:ADM-SITE-EDIT @role:admin @ui-verified
Feature: Edit a site page
  As a Super Admin I want to edit a legal or help page so that its wording is current.

  Background:
    Given I am signed in as a Super Admin and I open the "Privacy Notice" tab of the Admin console

  Scenario: Admin sees the page editor
    Then I see "Page content" with the current text in an editable canvas
    And I see "Formatting is saved when you publish. Drafts stay in this browser."
    And I see a "Formatting" toolbar with "Normal text", "Heading 1" to "Heading 3", "Bold (Ctrl+B)", "Italic (Ctrl+I)", "Underline (Ctrl+U)", "Strikethrough", "Align left", "Align center", "Align right", "Justify", "Bulleted list", "Numbered list", "Insert link", "Remove link", "Clear formatting", "Undo (Ctrl+Z)" and "Redo (Ctrl+Y)"

  Scenario: Admin types and formats
    When I type in the canvas
    Then the page shows "Unsaved changes"
    And I can apply formatting and undo or redo it

  Scenario: Admin adds a link
    When I choose "Insert link"
    Then I enter the "URL" and the link is added to the selected text

  Scenario: The company profile cannot load
    Given the company profile fails to load
    Then I see "Unable to load the company profile. Please retry."
