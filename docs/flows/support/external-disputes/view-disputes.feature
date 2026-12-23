@flow:SUP-EXTDISPUTE-VIEW @role:support @ui-verified
Feature: View external admission disputes
  As a support user I want to see student disputes about guide-recorded admissions so that I can decide them.

  Background:
    Given I am signed in as a support user and I open the "External Disputes" tab of the support console

  Scenario: Support user sees disputes
    Then I see "External admission disputes" with the student disputes
    And I see "No open disputes" and "Student wrong-link disputes appear here." when there are none

  Scenario: Support user upholds a dispute
    When I choose "Uphold dispute"
    And I write a "Resolution note"
    And I confirm
    Then the dispute is decided in the student's favour

  Scenario: Support user rejects a dispute
    When I choose "Reject dispute" and give a note
    Then the dispute is closed against the student
