@flow:GUIDE-CRM-NOTE @role:guide @ui-verified
Feature: Add a note to a student
  As a guide I want to write a note about a conversation so that the next session has context.

  Background:
    Given I am signed in as a guide and I have opened one of my students

  Scenario: Guide adds a note
    When I type the note in "What did you discuss? What did they agree to?"
    And I choose "Log work"
    Then I see "Note added."
    And the note appears in the student timeline

  Scenario: Guide submits an empty note
    When I choose "Log work" with nothing written
    Then the note is not saved
    And no timeline entry appears

  Scenario: Saving the note fails
    Given the note cannot be saved
    Then I see "Could not save the note."
    And my text stays in the box
