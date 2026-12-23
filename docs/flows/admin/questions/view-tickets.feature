@flow:ADM-QUESTIONS-VIEW @role:admin @ui-verified
Feature: View support tickets
  As a Super Admin I want to see the support tickets students and colleges raise so that I can answer them.

  Background:
    Given I am signed in as a Super Admin and I open the "Questions" tab of the Admin console

  Scenario: Admin sees support tickets
    Then I see "Support tickets"
    And each ticket shows its subject, category, message and status

  Scenario: No tickets yet
    Given no tickets have been raised
    Then I see "No support tickets yet."
