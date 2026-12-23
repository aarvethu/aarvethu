@flow:ADM-USER-CREATE @role:admin @ui-verified
Feature: Create a staff account
  As a Super Admin I want to create an Admin or Support staff account so that a new team member can sign in.

  Background:
    Given I am signed in as a Super Admin and I open the "Staff" tab of the Admin console

  Scenario: Admin creates a staff account
    When I choose "New account"
    Then I see "New staff account" with "Email", "Full name" and "Role"
    When I fill them and choose "Create account"
    Then it shows "Creating…" while it saves
    And the new account appears under "Staff accounts" with its role

  Scenario: Invalid email
    When I type an invalid email
    Then I see the email error and "Create account" cannot be used

  Scenario: Missing name
    When I leave "Full name" empty
    Then I see "Name is required."

  Scenario: Creating fails
    Given the account cannot be created
    Then I see "Could not create account" and the reason
    And no account is added
