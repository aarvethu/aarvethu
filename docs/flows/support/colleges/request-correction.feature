@flow:SUP-COL-CORRECTION @role:support @ui-verified
Feature: Request a correction from a college
  As a support user I want to ask a college to fix its profile so that students see accurate information.

  Background:
    Given I am signed in as a support user and I open the "College Management" tab of the support console

  Scenario: Support user requests a correction
    When I choose "Request correction" on a submitted or under-verification college
    Then I see the "Request correction" dialog with a note box
    When I write what needs fixing and confirm
    Then the note is sent to the college
    And the college is told to correct its profile

  Scenario: No note is written
    When I confirm without a note
    Then the request is not sent
    And I see what is missing

  Scenario: College is already live
    Given the college is already verified
    Then "Request correction" is not offered; I use "Suspend" to take it down if needed
