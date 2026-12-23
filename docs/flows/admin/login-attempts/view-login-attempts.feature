@flow:ADM-LOGINATTEMPTS-VIEW @role:admin @ui-verified
Feature: View unregistered login attempts
  As a Super Admin I want to see sign-in attempts by people who are not registered so that I can follow up or invite them.

  Background:
    Given I am signed in as a Super Admin and I open the "Login Attempts" tab of the Admin console

  Scenario: Admin sees the attempts
    Then I see "Unregistered login attempts"
    And each attempt shows the email or mobile tried and when it happened

  Scenario: Admin tells registered from unregistered
    Then attempts by an existing account show "Registered"
    And attempts by a new person show "Not registered"

  Scenario: Loading
    Given the attempts are still loading
    Then I see "Loading…"
