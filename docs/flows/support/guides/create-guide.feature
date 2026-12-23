@flow:SUP-GUIDE-CREATE @role:support @ui-verified
Feature: Create a guide account
  As a support user I want to create a guide account so that a guide who cannot sign up can still use the platform.

  Background:
    Given I am signed in as a support user and I open the "Guides" tab of the support console

  Scenario: Support user creates a guide
    When I choose "New guide"
    Then I see "New guide account" with "Temporary password", "Display name (optional)", "Headline (optional)", "Specialties (comma-separated)", "Regions (comma-separated)", "Experience (years)" and "Guidance fee (credits)"
    When I fill the email and a temporary password of at least 8 characters and save
    Then the new guide appears in the list
    And the guide can sign in with the temporary password

  Scenario: Temporary password is too short
    When I type a password shorter than 8 characters
    Then I see "At least 8 characters"
    And the account is not created

  Scenario: Creating fails
    Given the account cannot be created
    Then I see the reason in a message
    And no guide is added
