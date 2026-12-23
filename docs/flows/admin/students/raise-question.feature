@flow:ADM-STUDENT-QUESTION @role:admin @ui-verified
Feature: Raise a question for a student
  As a Super Admin I want to send a question to a student so that I can get information I need.

  Background:
    Given I am signed in as a Super Admin and I open the "Students" tab of the Admin console

  Scenario: Admin raises a question
    When I choose "Raise a question" for a student
    Then I type the question and send it
    And the question appears in "Sent Questions"

  Scenario: Admin sends an empty question
    When I try to send nothing
    Then nothing is sent
    And no question appears in "Sent Questions"

  Scenario: Sent questions cannot load or are empty
    Then I see "No questions" with "Raised questions will appear here."
    And if they cannot load I see "Could not load questions."
