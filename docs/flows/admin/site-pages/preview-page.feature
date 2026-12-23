@flow:ADM-SITE-PREVIEW @role:admin @ui-verified
Feature: Preview a site page
  As a Super Admin I want to preview the page before publishing so that I can check how it reads.

  Background:
    Given I am signed in as a Super Admin and I open the "Privacy Notice" tab of the Admin console

  Scenario: Admin previews the edited page
    When I choose "Preview"
    Then I see the page rendered as visitors will see it

  Scenario: Admin previews a published version
    Given the page has a version in "History"
    When I choose "Preview" on that version
    Then I see that version marked with its version number as a preview

  Scenario: Preview closes
    When I close the preview
    Then I am back on the editor with my edits intact
