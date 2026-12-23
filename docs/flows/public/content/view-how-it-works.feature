@flow:PUB-PAGE-HOW @role:public @ui-verified
Feature: Read How It Works
  As a visitor I want to see the stages of the admissions journey so that I know what happens at each step.

  Background:
    Given I am signed out and I open the "How It Works" page

  Scenario: Visitor reads the stages
    When the page loads
    Then I see the heading "How AARVETHU works."
    And I see the stages "Discover", "Compare", "Verify", "Apply", "Track" and "Enrol"
    And I see the stage menu labelled "Admissions stages"
    And I see closing text "Questions before you apply?"

  Scenario: Visitor jumps to a stage
    When I choose a stage from the "Admissions stages" menu
    Then the page scrolls to that stage
    And that stage's explanation is shown

  Scenario: Signed-in visitor still sees the public page
    Given I am signed in as a guide
    When I open the "How It Works" page
    Then I see the same stages and no console controls
