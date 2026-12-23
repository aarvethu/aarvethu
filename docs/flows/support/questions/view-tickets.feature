@flow:SUP-QUESTIONS-VIEW @role:support @ui-verified
Feature: View support tickets
  As a support user I want to see student support tickets so that I can answer them.

  Background:
    Given I am signed in as a support user and I open the "Questions" tab of the support console

  Scenario: Support user sees tickets
    Then I see "Support tickets" with each ticket's subject, student and status

  Scenario: No tickets
    Then the list is empty and no error is shown

  Scenario: Visitor who is not support staff
    Given I am signed out
    When I open the "Questions" tab
    Then I am asked to sign in as a support user
