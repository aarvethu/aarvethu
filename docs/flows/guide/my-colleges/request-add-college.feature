@flow:GUIDE-MYCOLLEGES-ADD @role:guide @ui-verified
Feature: Request to add a college
  As a guide I want to add a college to my list so that I can guide students for its courses.

  Background:
    Given I am signed in as a guide and I open the "My Colleges" tab of the guide console

  Scenario: Guide adds a college
    When I choose "Add a college"
    And I pick a college in "Select a college"
    And I type a department such as "Computer Science"
    And I choose "Add college"
    Then I see "Authorisation request sent to the college." or "College added to your list."
    And the college appears under "My colleges" with its status

  Scenario: Guide leaves the college empty
    When I choose "Add college" without choosing a college
    Then the college is not added
    And I see what is missing

  Scenario: Adding fails
    Given the college cannot be added
    Then I see the reason in a message
    And my list stays unchanged
