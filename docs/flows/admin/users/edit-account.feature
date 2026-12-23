@flow:ADM-USER-EDIT @role:admin @ui-verified
Feature: Suspend or restore a staff account
  As a Super Admin I want to suspend or restore a staff account so that a removed team member loses access.

  Background:
    Given I am signed in as a Super Admin and I open the "Staff" tab of the Admin console

  Scenario: Admin suspends an account
    Given an active account is listed under "Staff accounts"
    When I choose "Suspend"
    Then the account shows "Suspended"
    And the button becomes "Restore"

  Scenario: Admin restores an account
    Given an account shows "Suspended"
    When I choose "Restore"
    Then the "Suspended" badge is removed
    And the button becomes "Suspend"

  Scenario: Admin searches the list
    When I type in "Search email or name"
    Then only matching staff accounts are listed

  Scenario: No staff accounts yet
    Given no staff accounts exist
    Then I see "No staff accounts yet."
