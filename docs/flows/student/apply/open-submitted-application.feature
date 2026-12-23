@flow:STU-APPLY-VIEW-APP @role:student @ui-verified
Feature: Open the submitted application
  As a student I want to open my submitted application so that I can track what happens next.

  Background:
    Given I am signed in as a student and I have just submitted an application, or I open it from "My Applications"

  Scenario: Student opens the submitted application
    Then I see the application with its college, course, fee and current status
    And I see the stages it has passed
    And I see what the next action is

  Scenario: Student sees the wait for the college
    When the college has not yet responded
    Then the application shows it is waiting for the college review
    And I see the option to withdraw with a refund where allowed

  Scenario: Application is not mine
    Given the application belongs to another student
    When I try to open it
    Then I do not see its details
