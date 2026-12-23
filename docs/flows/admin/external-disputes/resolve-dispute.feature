@flow:ADM-EXTDISPUTE-RESOLVE @role:admin @ui-verified
Feature: Decide an external admission dispute
  As a Super Admin I want to decide a student's wrong-link dispute so that the right admission record is kept.

  Background:
    Given I am signed in as a Super Admin and I open the "External Disputes" tab of the Admin console

  Scenario: Admin upholds a dispute
    Then I see open disputes under "External Disputes"
    When I choose "Uphold dispute" and type a note in "Resolution note"
    Then the dispute is resolved in the student's favour and leaves the open list

  Scenario: Admin rejects a dispute
    When I choose "Reject dispute" and give a note in "Resolution note"
    Then the dispute is closed and the original record stands

  Scenario: No open disputes
    Given no disputes are open
    Then I see "No open disputes" and "Student wrong-link disputes appear here."

  Scenario: The decision fails
    Given the decision cannot be saved
    Then I see the reason in a message
    And the dispute stays open
