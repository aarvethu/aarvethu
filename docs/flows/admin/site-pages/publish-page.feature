@flow:ADM-SITE-PUBLISH @role:admin @ui-verified
Feature: Publish a site page version
  As a Super Admin I want to publish a new version of a page so that visitors see the updated text from the effective date.

  Background:
    Given I am signed in as a Super Admin and I open the "Privacy Notice" tab of the Admin console

  Scenario: Admin publishes a new version
    When I choose "Publish a new version"
    Then I see "New version" with an "Effective date"
    When I fill it and confirm
    Then it shows "Publishing…" while it saves
    And the page shows "Current" for the new version and "Not published" is gone

  Scenario: Admin sees the version history
    When I open "History"
    Then I see each version marked "Current" or "Superseded"
    And older versions show as "Superseded"

  Scenario: No versions yet
    Given the page has never been published
    Then I see "No versions published yet."

  Scenario: Publishing fails
    Given the version cannot be published
    Then I see "Could not publish."
    And the previous version stays live
